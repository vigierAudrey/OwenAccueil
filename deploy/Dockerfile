# PocketBase (base de données + comptes + serveur de fichiers) pour les applis d'Owen.
# Binaire officiel téléchargé depuis GitHub, empreinte SHA-256 vérifiée.
# Mise à jour : changer PB_VERSION ici et dans docker-compose.yml, puis
#   docker compose up -d --build
FROM alpine:3.22

ARG PB_VERSION=0.40.6

RUN apk add --no-cache ca-certificates tzdata \
 && cd /tmp \
 && wget -q "https://github.com/pocketbase/pocketbase/releases/download/v${PB_VERSION}/pocketbase_${PB_VERSION}_linux_amd64.zip" \
 && wget -q "https://github.com/pocketbase/pocketbase/releases/download/v${PB_VERSION}/checksums.txt" \
 && grep " pocketbase_${PB_VERSION}_linux_amd64.zip$" checksums.txt | sha256sum -c - \
 && mkdir -p /pb && unzip -q "pocketbase_${PB_VERSION}_linux_amd64.zip" pocketbase -d /pb \
 && rm -f /tmp/*

ENV TZ=Europe/Paris
EXPOSE 8090

# pb_data : la base (monté depuis l'hôte) ; pb_public : les applis (lecture seule).
CMD ["/pb/pocketbase", "serve", "--http=0.0.0.0:8090", "--dir=/pb/pb_data", "--publicDir=/pb/pb_public", "--migrationsDir=/pb/pb_migrations", "--hooksDir=/pb/pb_hooks"]
