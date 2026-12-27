FROM python:3.13-slim
WORKDIR /app
COPY backend/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY backend/ .
# Las partidas viven en /datos: monta ahí un disco persistente o se perderán al redesplegar.
ENV MUS_DB=/datos/mus.db PORT=8000
VOLUME /datos
CMD ["sh", "-c", "mkdir -p /datos && exec gunicorn --bind 0.0.0.0:$PORT --workers 1 --threads 4 app:app"]
