from flask import Flask, request, jsonify
from flask_cors import CORS
import psycopg2
import os
import jwt
from datetime import datetime, timedelta
from dotenv import load_dotenv
import re  # läggs nära dina övriga imports

_SPACE = re.compile(r"\s+")

def normalize_merchant(s: str) -> str:
    """lowercase + trim + komprimera mellanslag"""
    if not s:
        return ""
    s = s.strip().lower()
    s = _SPACE.sub(" ", s)
    return s


# Hämtar miljövariabler från .env filen
load_dotenv()

print("DB_HOST:", os.getenv("DB_HOST"))
print("DB_NAME:", os.getenv("DB_NAME"))
print("DB_USER:", os.getenv("DB_USER"))
print("DB_PASSWORD är satt?", bool(os.getenv("DB_PASSWORD")))

app = Flask(__name__)
CORS(app)  # Tillåter requests från frontend

# Kopplar upp mot databasen
def get_db_connection():
    return psycopg2.connect(
        host=os.getenv('DB_HOST'),
        port=os.getenv('DB_PORT'),
        database=os.getenv('DB_NAME'),
        user=os.getenv('DB_USER'),
        password=os.getenv('DB_PASSWORD')
    )

# Skapar en JWT token för användaren
def create_token(user_id, username):
    token = jwt.encode(
        {
            'user_id': user_id,
            'username': username,
            'exp': datetime.utcnow() + timedelta(days=1)  # Token giltig i 1 dag
        },
        os.getenv('JWT_SECRET'),
        algorithm='HS256'
    )
    return token

# Kollar om användaren har en giltig token
def verify_token_and_get_user_id():
    auth_header = request.headers.get('Authorization')
    if not auth_header or not auth_header.startswith('Bearer '):
        return None
    
    token = auth_header.split(' ')[1]
    try:
        payload = jwt.decode(token, os.getenv('JWT_SECRET'), algorithms=['HS256'])
        return payload.get('user_id')
    except (jwt.ExpiredSignatureError, jwt.InvalidTokenError):
        return None

# API för att registrera ny användare
@app.route('/api/register', methods=['POST'])
def register():
    data = request.get_json()
    fullname = data.get('fullname')
    email = data.get('email')
    password = data.get('password')
    
    if not fullname or not email or not password:
        return jsonify({'error': 'Du måste fylla i alla fält'}), 400
    
    try:
        conn = get_db_connection()
        cur = conn.cursor()
        
        # Kolla om mailen redan finns
        cur.execute("SELECT user_id FROM users WHERE email = %s", (email,))
        if cur.fetchone():
            return jsonify({'error': 'Mailen används redan'}), 409
        
        # Lägg till användaren i databasen
        cur.execute(
            "INSERT INTO users (fullname, email, password_hash) VALUES (%s, %s, %s) RETURNING user_id",
            (fullname, email, password)  # TODO: Lägg till lösenordskryptering senare
        )
        
        user_id = cur.fetchone()[0]
        conn.commit()
        
        # Skapa token och skicka tillbaka
        token = create_token(user_id, email)
        
        return jsonify({
            'token': token,
            'user': {
                'id': user_id,
                'email': email,
                'fullname': fullname
            }
        }), 201
            
    except Exception as e:
        if 'conn' in locals():
            conn.rollback()
        return jsonify({'error': str(e)}), 500
    finally:
        if 'cur' in locals():
            cur.close()
        if 'conn' in locals():
            conn.close()

# API för att logga in
@app.route('/api/login', methods=['POST'])
def login():
    data = request.get_json()
    username = data.get('username')
    password = data.get('password')
    
    if not username or not password:
        return jsonify({'error': 'Du måste ange både mail och lösenord'}), 400
    
    try:
        conn = get_db_connection()
        cur = conn.cursor()
        
        # Hämta användaren från databasen
        cur.execute(
            "SELECT user_id, email, password_hash, fullname FROM users WHERE email = %s",
            (username,)
        )
        user = cur.fetchone()
        
        # Kolla om användaren finns och lösenordet stämmer
        if user and user[2] == password:  # TODO: Lägg till lösenordskryptering senare
            # Uppdatera senaste inloggning
            cur.execute(
                "UPDATE users SET last_login = CURRENT_TIMESTAMP WHERE user_id = %s",
                (user[0],)
            )
            conn.commit()
            
            token = create_token(user[0], user[1])
            return jsonify({
                'token': token,
                'user': {
                    'id': user[0],
                    'email': user[1],
                    'fullname': user[3]
                }
            })
        else:
            return jsonify({'error': 'Fel mail eller lösenord'}), 401
            
    except Exception as e:
        return jsonify({'error': str(e)}), 500
    finally:
        if 'cur' in locals():
            cur.close()
        if 'conn' in locals():
            conn.close()

# API för att kolla om token är giltig
@app.route('/api/verify-token', methods=['GET'])
def verify_token():
    auth_header = request.headers.get('Authorization')
    if not auth_header or not auth_header.startswith('Bearer '):
        return jsonify({'error': 'Ingen token hittades'}), 401
    
    token = auth_header.split(' ')[1]
    try:
        payload = jwt.decode(token, os.getenv('JWT_SECRET'), algorithms=['HS256'])
        return jsonify({'valid': True, 'user': payload})
    except jwt.ExpiredSignatureError:
        return jsonify({'error': 'Token har gått ut'}), 401
    except jwt.InvalidTokenError:
        return jsonify({'error': 'Ogiltig token'}), 401

# API för att hämta alla transaktioner
@app.route('/api/transactions', methods=['GET'])
def get_transactions():
    user_id = verify_token_and_get_user_id()
    if not user_id:
        return jsonify({'error': 'Du måste logga in först'}), 401
    
    try:
        conn = get_db_connection()
        cur = conn.cursor()
        
        # Hämta transaktioner och deras kategorier
        cur.execute(
            """
            SELECT t.transaction_id, t.amount, t.description, t.date, 
                   c.name as category, c.category_id
            FROM transactions t
            LEFT JOIN categories c ON t.category_id = c.category_id
            WHERE t.user_id = %s
            ORDER BY t.date DESC
            """,
            (user_id,)
        )
        
        # Gör om resultatet till en lista med dictionaries
        transactions = []
        for row in cur.fetchall():
            transactions.append({
                'id': row[0],
                'amount': float(row[1]),
                'description': row[2],
                'date': str(row[3]),
                'category': row[4],
                'category_id': row[5]
            })
        
        return jsonify(transactions)
    
    except Exception as e:
        return jsonify({'error': str(e)}), 500
    finally:
        if 'cur' in locals():
            cur.close()
        if 'conn' in locals():
            conn.close()

# API för att skapa ny transaktion
@app.route('/api/transactions', methods=['POST'])
def create_transaction():
    user_id = verify_token_and_get_user_id()
    if not user_id:
        return jsonify({'error': 'Du måste logga in först'}), 401

    data = request.get_json()
    amount = data.get('amount')
    description = data.get('description')
    date = data.get('date')
    category = data.get('category')        # kategorins namn (som i din nuvarande kod)
    merchant = (data.get('merchant') or '').strip()
    remember = bool(data.get('remember', False))

    if not amount or not description or not date or not category:
        return jsonify({'error': 'Du måste fylla i alla fält'}), 400

    try:
        conn = get_db_connection()
        cur = conn.cursor()

        # 1) Hämta eller skapa category_id
        cur.execute("SELECT category_id FROM categories WHERE name = %s", (category,))
        row = cur.fetchone()
        if row:
            category_id = row[0]
        else:
            cur.execute(
                "INSERT INTO categories (name) VALUES (%s) RETURNING category_id",
                (category,)
            )
            category_id = cur.fetchone()[0]

        # 2) Skapa transaktion (utan merchant-kolumn)
        cur.execute("""
            INSERT INTO transactions (user_id, category_id, amount, description, date)
            VALUES (%s, %s, %s, %s, %s)
            RETURNING transaction_id
        """, (user_id, category_id, amount, description, date))
        transaction_id = cur.fetchone()[0]

        # 3) Om användaren vill komma ihåg kategori för denna merchant → spara regeln
        if remember and merchant and category_id:
            norm = normalize_merchant(merchant)
            cur.execute("""
                INSERT INTO public.merchant_rules (user_id, merchant_raw, merchant_norm, category_id)
                VALUES (%s, %s, %s, %s)
                ON CONFLICT (user_id, merchant_norm)
                DO UPDATE SET category_id = EXCLUDED.category_id,
                              merchant_raw = EXCLUDED.merchant_raw
            """, (user_id, merchant, norm, category_id))

        conn.commit()

        return jsonify({
            'id': transaction_id,
            'amount': float(amount),
            'description': description,
            'date': date,
            'category': category,
            'category_id': category_id
        }), 201

    except Exception as e:
        if 'conn' in locals():
            conn.rollback()
        return jsonify({'error': str(e)}), 500

    finally:
        if 'cur' in locals(): cur.close()
        if 'conn' in locals(): conn.close()

# API för att uppdatera en transaktion
@app.route('/api/transactions/<int:transaction_id>', methods=['PUT'])
def update_transaction(transaction_id):
    user_id = verify_token_and_get_user_id()
    if not user_id:
        return jsonify({'error': 'Du måste logga in först'}), 401
    
    data = request.get_json()
    amount = data.get('amount')
    description = data.get('description')
    date = data.get('date')
    category = data.get('category')
    
    if not amount or not description or not date or not category:
        return jsonify({'error': 'Du måste fylla i alla fält'}), 400
    
    try:
        conn = get_db_connection()
        cur = conn.cursor()
        
        # Kolla att transaktionen tillhör användaren
        cur.execute(
            "SELECT transaction_id FROM transactions WHERE transaction_id = %s AND user_id = %s",
            (transaction_id, user_id)
        )
        
        if not cur.fetchone():
            return jsonify({'error': 'Kunde inte hitta transaktionen'}), 404
        
        # Kolla om kategorin finns, annars skapa ny
        cur.execute("SELECT category_id FROM categories WHERE name = %s", (category,))
        category_result = cur.fetchone()
        
        if category_result:
            category_id = category_result[0]
        else:
            cur.execute(
                "INSERT INTO categories (name) VALUES (%s) RETURNING category_id",
                (category,)
            )
            category_id = cur.fetchone()[0]
        
        # Uppdatera transaktionen
        cur.execute(
            """
            UPDATE transactions
            SET category_id = %s, amount = %s, description = %s, date = %s, updated_at = CURRENT_TIMESTAMP
            WHERE transaction_id = %s
            """,
            (category_id, amount, description, date, transaction_id)
        )
        
        conn.commit()
        
        return jsonify({
            'id': transaction_id,
            'amount': float(amount),
            'description': description,
            'date': date,
            'category': category,
            'category_id': category_id
        })
        
    except Exception as e:
        if 'conn' in locals():
            conn.rollback()
        return jsonify({'error': str(e)}), 500
    finally:
        if 'cur' in locals():
            cur.close()
        if 'conn' in locals():
            conn.close()

# ---------------------------------------
# Auto-kategorisering per mottagare (rules + suggest)
# ---------------------------------------

@app.route('/api/suggest', methods=['GET'])
def suggest_category():
    user_id = verify_token_and_get_user_id()
    if not user_id:
        return jsonify({'error': 'Du måste logga in först'}), 401

    merchant = (request.args.get('merchant') or '').strip()
    norm = normalize_merchant(merchant)
    if not norm:
        return jsonify({'category_id': None, 'category_name': None, 'explanation': None}), 200

    try:
        conn = get_db_connection()
        cur = conn.cursor()
        cur.execute("""
            SELECT mr.category_id, mr.merchant_raw, c.name
            FROM public.merchant_rules mr
            JOIN public.categories c ON c.category_id = mr.category_id
            WHERE mr.user_id = %s AND mr.merchant_norm = %s
            LIMIT 1
        """, (user_id, norm))
        row = cur.fetchone()
        if not row:
            return jsonify({'category_id': None, 'category_name': None, 'explanation': None}), 200

        return jsonify({
            'category_id': row[0],
            'category_name': row[2],
            'explanation': f"Föreslagen p.g.a. tidigare val för {row[1]}"
        }), 200

    except Exception as e:
        return jsonify({'error': str(e)}), 500
    finally:
        if 'cur' in locals(): cur.close()
        if 'conn' in locals(): conn.close()


@app.route('/api/rules', methods=['GET'])
def list_rules():
    user_id = verify_token_and_get_user_id()
    if not user_id:
        return jsonify({'error': 'Du måste logga in först'}), 401

    try:
        conn = get_db_connection()
        cur = conn.cursor()
        cur.execute("""
            SELECT mr.rule_id, mr.merchant_raw, mr.category_id, c.name, mr.updated_at
            FROM public.merchant_rules mr
            JOIN public.categories c ON c.category_id = mr.category_id
            WHERE mr.user_id = %s
            ORDER BY mr.merchant_raw ASC
        """, (user_id,))
        rows = cur.fetchall()

        out = []
        for r in rows:
            out.append({
                'rule_id': r[0],
                'merchant': r[1],
                'category_id': r[2],
                'category_name': r[3],
                'updated_at': r[4].isoformat() if r[4] else None
            })
        return jsonify(out), 200

    except Exception as e:
        return jsonify({'error': str(e)}), 500
    finally:
        if 'cur' in locals(): cur.close()
        if 'conn' in locals(): conn.close()


@app.route('/api/rules', methods=['POST'])
def upsert_rule():
    user_id = verify_token_and_get_user_id()
    if not user_id:
        return jsonify({'error': 'Du måste logga in först'}), 401

    data = request.get_json() or {}
    merchant = (data.get('merchant') or '').strip()
    category_id = data.get('category_id')

    if not merchant or not category_id:
        return jsonify({'error': 'merchant och category_id krävs'}), 400

    norm = normalize_merchant(merchant)

    try:
        conn = get_db_connection()
        cur = conn.cursor()
        cur.execute("""
            INSERT INTO public.merchant_rules (user_id, merchant_raw, merchant_norm, category_id)
            VALUES (%s, %s, %s, %s)
            ON CONFLICT (user_id, merchant_norm)
            DO UPDATE SET category_id = EXCLUDED.category_id,
                          merchant_raw = EXCLUDED.merchant_raw
            RETURNING rule_id
        """, (user_id, merchant, norm, category_id))
        rid = cur.fetchone()[0]
        conn.commit()
        return jsonify({'status': 'ok', 'rule_id': rid}), 200

    except Exception as e:
        if 'conn' in locals(): conn.rollback()
        return jsonify({'error': str(e)}), 500
    finally:
        if 'cur' in locals(): cur.close()
        if 'conn' in locals(): conn.close()


@app.route('/api/rules/<int:rule_id>', methods=['DELETE'])
def delete_rule(rule_id: int):
    user_id = verify_token_and_get_user_id()
    if not user_id:
        return jsonify({'error': 'Du måste logga in först'}), 401

    try:
        conn = get_db_connection()
        cur = conn.cursor()
        cur.execute("""
            DELETE FROM public.merchant_rules
            WHERE rule_id = %s AND user_id = %s
            RETURNING rule_id
        """, (rule_id, user_id))
        row = cur.fetchone()
        conn.commit()

        if not row:
            return jsonify({'error': 'Hittar inte regeln'}), 404
        return jsonify({'status': 'deleted'}), 200

    except Exception as e:
        if 'conn' in locals(): conn.rollback()
        return jsonify({'error': str(e)}), 500
    finally:
        if 'cur' in locals(): cur.close()
        if 'conn' in locals(): conn.close()


# API för att ta bort en transaktion
@app.route('/api/transactions/<int:transaction_id>', methods=['DELETE'])
def delete_transaction(transaction_id):
    user_id = verify_token_and_get_user_id()
    if not user_id:
        return jsonify({'error': 'Du måste logga in först'}), 401
    
    try:
        conn = get_db_connection()
        cur = conn.cursor()
        
        # Kolla att transaktionen tillhör användaren
        cur.execute(
            "SELECT transaction_id FROM transactions WHERE transaction_id = %s AND user_id = %s",
            (transaction_id, user_id)
        )
        
        if not cur.fetchone():
            return jsonify({'error': 'Kunde inte hitta transaktionen'}), 404
        
        # Ta bort transaktionen
        cur.execute("DELETE FROM transactions WHERE transaction_id = %s", (transaction_id,))
        conn.commit()
        
        return jsonify({'success': True, 'message': 'Transaktionen har tagits bort'})
        
    except Exception as e:
        conn.rollback()
        return jsonify({'error': str(e)}), 500
    finally:
        if 'cur' in locals():
            cur.close()
        if 'conn' in locals():
            conn.close()

# API för att hämta kategorier
@app.route('/api/categories', methods=['GET'])
def get_categories():
    user_id = verify_token_and_get_user_id()
    if not user_id:
        return jsonify({'error': 'Du måste logga in först'}), 401
    
    try:
        conn = get_db_connection()
        cur = conn.cursor()
        
        # Hämta alla kategorier som är standard eller skapade av användaren
        cur.execute(
            """
            SELECT category_id, name, description, is_default
            FROM categories
            WHERE is_default = true
            OR category_id IN (
                SELECT category_id FROM user_categories WHERE user_id = %s
            )
            ORDER BY name
            """,
            (user_id,)
        )
        
        categories = []
        for row in cur.fetchall():
            categories.append({
                'id': row[0],
                'name': row[1],
                'description': row[2],
                'is_default': row[3]
            })
        
        return jsonify(categories)
    
    except Exception as e:
        return jsonify({'error': str(e)}), 500
    finally:
        if 'cur' in locals():
            cur.close()
        if 'conn' in locals():
            conn.close()

# API för att spara budget
@app.route('/api/budgets', methods=['POST'])
def create_budget():
    user_id = verify_token_and_get_user_id()
    if not user_id:
        return jsonify({'error': 'Du måste logga in först'}), 401
    
    data = request.get_json()
    budget_data = data.get('budget')
    categories = data.get('categories')
    
    if not all([budget_data, categories]):
        return jsonify({'error': 'Ofullständig data'}), 400
    
    try:
        conn = get_db_connection()
        cur = conn.cursor()
        
        # Kolla om det redan finns en budget för denna månad
        cur.execute("""
            SELECT budget_id FROM user_budgets 
            WHERE user_id = %s AND month = %s
        """, (user_id, budget_data['month']))
        
        existing_budget = cur.fetchone()
        
        if existing_budget:
            budget_id = existing_budget[0]
            # Uppdatera existerande budget
            cur.execute("""
                UPDATE user_budgets 
                SET total_amount = %s, name = %s, updated_at = CURRENT_TIMESTAMP
                WHERE budget_id = %s
                RETURNING budget_id
            """, (budget_data['total_amount'], budget_data['name'], budget_id))
            
            # Ta bort gamla budgetkategorier
            cur.execute("DELETE FROM budget_categories WHERE budget_id = %s", (budget_id,))
        else:
            # Skapa ny budget
            cur.execute("""
                INSERT INTO user_budgets (user_id, month, total_amount, name)
                VALUES (%s, %s, %s, %s)
                RETURNING budget_id
            """, (user_id, budget_data['month'], budget_data['total_amount'], budget_data['name']))
            budget_id = cur.fetchone()[0]
        
        # Lägg till budgetkategorier
        for category in categories:
            # Kolla om kategorin finns
            cur.execute(
                "SELECT category_id FROM categories WHERE name = %s",
                (category['name'],)
            )
            result = cur.fetchone()
            
            if result:
                category_id = result[0]
            else:
                cur.execute(
                    "INSERT INTO categories (name) VALUES (%s) RETURNING category_id",
                    (category['name'],)
                )
                category_id = cur.fetchone()[0]
            
            # Beräkna procentsats
            percentage = (category['amount'] / budget_data['total_amount']) * 100
            
            # Lägg till budgetkategori
            cur.execute("""
                INSERT INTO budget_categories (budget_id, category_id, amount, percentage)
                VALUES (%s, %s, %s, %s)
            """, (budget_id, category_id, category['amount'], percentage))

        # Skapa lönetransaktion
        # Hämta kategorin "Lön"
        cur.execute("SELECT category_id FROM categories WHERE name = 'Lön'")
        salary_category = cur.fetchone()
        if not salary_category:
            cur.execute("INSERT INTO categories (name, is_default) VALUES ('Lön', true) RETURNING category_id")
            salary_category = cur.fetchone()

        # Kolla om det redan finns en lönetransaktion för denna månad
        month_start = datetime.strptime(budget_data['month'], '%Y-%m-%d').replace(day=1)
        month_end = (month_start + timedelta(days=32)).replace(day=1) - timedelta(days=1)
        
        cur.execute("""
            SELECT transaction_id 
            FROM transactions 
            WHERE user_id = %s 
            AND category_id = %s 
            AND date BETWEEN %s AND %s
        """, (user_id, salary_category[0], month_start, month_end))
        
        existing_salary = cur.fetchone()
        
        if not existing_salary:
            # Skapa ny lönetransaktion
            cur.execute("""
                INSERT INTO transactions (user_id, category_id, amount, description, date)
                VALUES (%s, %s, %s, %s, %s)
            """, (
                user_id, 
                salary_category[0], 
                budget_data['total_amount'],
                'Månadslön',
                month_start
            ))
        
        conn.commit()
        return jsonify({
            'message': 'Budget sparad', 
            'budget_id': budget_id,
            'action': 'updated' if existing_budget else 'created'
        }), 201
        
    except Exception as e:
        conn.rollback()
        print('Error saving budget:', str(e))
        return jsonify({'error': str(e)}), 500
    finally:
        if 'cur' in locals():
            cur.close()
        if 'conn' in locals():
            conn.close()

# API för att hämta alla budgets
@app.route('/api/budgets', methods=['GET'])
def get_budgets():
    user_id = verify_token_and_get_user_id()
    if not user_id:
        return jsonify({'error': 'Du måste logga in först'}), 401
    
    try:
        conn = get_db_connection()
        cur = conn.cursor()
        
        # Hämta alla budgets för användaren
        cur.execute("""
            SELECT b.budget_id, b.name, b.total_amount, b.month, b.is_active,
                   c.name as category_name, bc.amount, bc.percentage
            FROM user_budgets b
            LEFT JOIN budget_categories bc ON b.budget_id = bc.budget_id
            LEFT JOIN categories c ON bc.category_id = c.category_id
            WHERE b.user_id = %s
            ORDER BY b.month DESC
        """, (user_id,))
        
        rows = cur.fetchall()
        
        # Strukturera om data
        budgets = {}
        for row in rows:
            budget_id = row[0]
            if budget_id not in budgets:
                budgets[budget_id] = {
                    'budget_id': budget_id,
                    'name': row[1],
                    'total_amount': float(row[2]),
                    'month': row[3].strftime('%Y-%m-%d'),
                    'is_active': row[4],
                    'categories': []
                }
            
            if row[5]:  # Om det finns en kategori
                budgets[budget_id]['categories'].append({
                    'name': row[5],
                    'amount': float(row[6]),
                    'percentage': float(row[7])
                })
        
        return jsonify(list(budgets.values()))
        
    except Exception as e:
        return jsonify({'error': str(e)}), 500
    finally:
        if 'cur' in locals():
            cur.close()
        if 'conn' in locals():
            conn.close()

# API för att sätta en budget som aktiv
@app.route('/api/budgets/<int:budget_id>/set-current', methods=['POST'])
def set_current_budget(budget_id):
    user_id = verify_token_and_get_user_id()
    if not user_id:
        return jsonify({'error': 'Du måste logga in först'}), 401
    
    try:
        conn = get_db_connection()
        cur = conn.cursor()
        
        # Kolla att budgeten tillhör användaren
        cur.execute("""
            SELECT budget_id FROM user_budgets 
            WHERE budget_id = %s AND user_id = %s
        """, (budget_id, user_id))
        
        if not cur.fetchone():
            return jsonify({'error': 'Kunde inte hitta budgeten'}), 404
        
        # Sätt alla andra budgets som inaktiva
        cur.execute("""
            UPDATE user_budgets 
            SET is_active = false 
            WHERE user_id = %s
        """, (user_id,))
        
        # Sätt den valda budgeten som aktiv
        cur.execute("""
            UPDATE user_budgets 
            SET is_active = true 
            WHERE budget_id = %s
        """, (budget_id,))
        
        conn.commit()
        return jsonify({'message': 'Budget satt som aktiv'})
        
    except Exception as e:
        conn.rollback()
        return jsonify({'error': str(e)}), 500
    finally:
        if 'cur' in locals():
            cur.close()
        if 'conn' in locals():
            conn.close()

# API för att inaktivera en budget
@app.route('/api/budgets/<int:budget_id>/deactivate', methods=['POST'])
def deactivate_budget(budget_id):
    user_id = verify_token_and_get_user_id()
    if not user_id:
        return jsonify({'error': 'Du måste logga in först'}), 401
    
    try:
        conn = get_db_connection()
        cur = conn.cursor()
        
        # Kolla att budgeten tillhör användaren
        cur.execute("""
            SELECT budget_id FROM user_budgets 
            WHERE budget_id = %s AND user_id = %s
        """, (budget_id, user_id))
        
        if not cur.fetchone():
            return jsonify({'error': 'Kunde inte hitta budgeten'}), 404
        
        # Inaktivera budgeten
        cur.execute("""
            UPDATE user_budgets 
            SET is_active = false 
            WHERE budget_id = %s
        """, (budget_id,))
        
        conn.commit()
        return jsonify({'message': 'Budget inaktiverad'})
        
    except Exception as e:
        conn.rollback()
        return jsonify({'error': str(e)}), 500
    finally:
        if 'cur' in locals():
            cur.close()
        if 'conn' in locals():
            conn.close()

# API för att ta bort en budget
@app.route('/api/budgets/<int:budget_id>', methods=['DELETE'])
def delete_budget(budget_id):
    user_id = verify_token_and_get_user_id()
    if not user_id:
        return jsonify({'error': 'Du måste logga in först'}), 401
    
    try:
        conn = get_db_connection()
        cur = conn.cursor()
        
        # Kolla att budgeten tillhör användaren
        cur.execute("""
            SELECT budget_id FROM user_budgets 
            WHERE budget_id = %s AND user_id = %s
        """, (budget_id, user_id))
        
        if not cur.fetchone():
            return jsonify({'error': 'Kunde inte hitta budgeten'}), 404
        
        # Ta bort budgetkategorier först (pga foreign key constraint)
        cur.execute("DELETE FROM budget_categories WHERE budget_id = %s", (budget_id,))
        
        # Ta bort budgeten
        cur.execute("DELETE FROM user_budgets WHERE budget_id = %s", (budget_id,))
        
        conn.commit()
        return jsonify({'message': 'Budget borttagen'})
        
    except Exception as e:
        conn.rollback()
        return jsonify({'error': str(e)}), 500
    finally:
        if 'cur' in locals():
            cur.close()
        if 'conn' in locals():
            conn.close()

# API för att hämta aktuell budget
@app.route('/api/budgets/current', methods=['GET'])
def get_current_budget():
    user_id = verify_token_and_get_user_id()
    if not user_id:
        return jsonify({'error': 'Du måste logga in först'}), 401
    
    try:
        conn = get_db_connection()
        cur = conn.cursor()
        
        # Hämta aktiv budget
        cur.execute("""
            SELECT b.budget_id, b.name, b.total_amount, b.month,
                   c.name as category_name, bc.amount, bc.percentage
            FROM user_budgets b
            LEFT JOIN budget_categories bc ON b.budget_id = bc.budget_id
            LEFT JOIN categories c ON bc.category_id = c.category_id
            WHERE b.user_id = %s AND b.is_active = true
        """, (user_id,))
        
        rows = cur.fetchall()
        
        if not rows:
            return jsonify({'message': 'Ingen aktiv budget hittad'}), 404
        
        # Strukturera om data
        budget = {
            'budget_id': rows[0][0],
            'name': rows[0][1],
            'total_amount': float(rows[0][2]),
            'month': rows[0][3].strftime('%Y-%m-%d'),
            'categories': []
        }
        
        for row in rows:
            if row[4]:  # Om det finns en kategori
                budget['categories'].append({
                    'name': row[4],
                    'amount': float(row[5]),
                    'percentage': float(row[6])
                })
        
        return jsonify(budget)
        
    except Exception as e:
        return jsonify({'error': str(e)}), 500
    finally:
        if 'cur' in locals():
            cur.close()
        if 'conn' in locals():
            conn.close()

if __name__ == '__main__':
    app.run(debug=True, port=int(os.getenv('PORT', 3000))) 