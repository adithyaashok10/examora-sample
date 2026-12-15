FROM python:3.11-slim

WORKDIR /app

# Install system dependencies for pymupdf and document rendering
RUN apt-get update && apt-get install -y --no-install-recommends \
    build-essential \
    libpq-dev \
    && rm -rf /var/lib/apt/lists/*

COPY backend/requirements.txt /app/backend/requirements.txt
RUN pip install --no-cache-dir -r /app/backend/requirements.txt

COPY . /app

EXPOSE 8000

CMD ["sh", "-c", "python -m backend.app.database.init_db && uvicorn backend.app.main:app --host 0.0.0.0 --port 8000"]
