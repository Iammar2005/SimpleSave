# SimpleSave

A Swedish-language budgeting app built by a student team at Malmö University. Users can plan a monthly budget, record transactions and see how spending is distributed across categories.

**Portfolio copy by Ammar Imeri** · Python · Flask · PostgreSQL · JavaScript · HTML/CSS

## My contribution

I worked on the settings and transaction screens, usability testing and the connection between the interface and the database. My individual extension focused on a repetitive task: choosing a category every time a user enters the same merchant.

1. The [transaction form](frontend/scripts/transaktioner.js) waits briefly after the user types a merchant name before requesting a suggestion.
2. The [Flask API](backend/app.py) normalises the name by trimming whitespace and converting it to lowercase. It looks up a matching rule for that user.
3. The [PostgreSQL schema](backend/schema.sql) links a merchant rule to a user and a category. The interface can display the suggested category and an explanation.

## Explore the project

| Area | Source |
| --- | --- |
| Budget calculation | [Budget form](frontend/budgetraknare.html) · [Calculation logic](frontend/scripts/budgetraknare.js) |
| Account preferences | [Settings](frontend/settings.html) |
| Spending overview | [Dashboard](frontend/scripts/dashboard.js) |
| Transaction entry | [Form](frontend/transaktioner.html) · [Client logic](frontend/scripts/transaktioner.js) |

## Local demo

> **Use fictional data and a unique, disposable password only.** This coursework version stores passwords in plain text and runs Flask in debug mode. Keep it on localhost. It is unsuitable for production or real financial information.

The following setup assumes Python 3.11, PostgreSQL and a local PostgreSQL role with permission to create a database. Run commands from the repository root on macOS or Linux.

```sh
python3.11 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
createdb simplesave_demo
psql -v ON_ERROR_STOP=1 -d simplesave_demo -f backend/schema.sql
cp backend/.env.example backend/.env
```

Set the database credentials in `backend/.env` to match your local role and supply a fresh random value for `JWT_SECRET`. Keep that file private. Start the API with `python backend/app.py`. In another terminal, run `python3 -m http.server 8000 --bind 127.0.0.1` from the repository root. Open [the registration page](http://127.0.0.1:8000/frontend/register.html) and create a fictional account. The frontend calls the API on port 3000.

## Project history

This is a snapshot of my development branch from the SimpleSave group project. The application was a team effort. This copy excludes the original Git history, local configuration and seeded test user. Contact details on the demo page have been replaced with placeholders.
