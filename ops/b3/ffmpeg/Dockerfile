# Same image and user as the existing d10-ffmpeg service; replace its image only after validation.
FROM python:3.12-slim-bookworm
RUN apt-get update && apt-get install -y --no-install-recommends \
    ffmpeg fonts-dejavu-core fonts-noto-core ca-certificates curl \
    && rm -rf /var/lib/apt/lists/* \
    && useradd --create-home --uid 10001 d10 \
    && mkdir -p /app /work && chown -R d10:d10 /app /work
WORKDIR /app
COPY server.py b3_media.py b3_brand.py /app/
USER d10
EXPOSE 8000
CMD ["python", "-u", "/app/server.py"]
