# Electric Meter SR No. OCR Scanner (SBPDCL)

A full-stack web application built for **South Bihar Power Distribution Company Limited (SBPDCL)** to scan, verify, and manage electric meter serial numbers using OCR and manual lookup against the Nawada master database.

## Live Demo
- **Frontend (Netlify):** https://sbpdcl-ocr-meter.netlify.app

## Features
- **Administrator & Field Officer Auth:** Login, sign up, profile updates (with photo upload), password changes, and security activity logs.
- **Meter Verification:** Look up meter serial numbers manually or via OCR photo upload against the `master_data_nawada` PostgreSQL table.
- **Dashboard Summary:** Real-time counts of registered meters, consumers, total inspections, pending inspections, and the 10 most recent checks.
- **Complaint Management:** Submit, track, and update complaints with optional file attachments (up to 1 MB).

## Tech Stack
- **Frontend:** HTML, CSS, JavaScript (deployed on Netlify)
- **Backend:** Python, FastAPI, SQLAlchemy, Pydantic, Uvicorn
- **Database:** PostgreSQL (`psycopg`)

## Project Structure
- `index.html`, `style.css`, `script.js` — Frontend UI and API integration
- `sbpdcl-logo.png`, `image.jpeg` — Static assets
- `main.py` — FastAPI routes, CORS, file uploads, and startup logic
- `database.py` — SQLAlchemy engine and session setup (reads `DATABASE_URL` from environment)
- `database_model.py` — ORM models (`admin_users`, `meter_records`, `master_data_nawada`, `meter_inspections`, `complaints`, `security_activities`)
- `model.py` — Pydantic request/response schemas
- `requirements.txt` — Python dependencies

## Local Setup (Backend)
1. Install dependencies:
   ```bash
   pip install -r requirements.txt
