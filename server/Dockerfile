# Build multi-stage: o estágio 1 tem o Go inteiro (~300 MB) só para compilar;
# a imagem final leva apenas o binário (~15 MB).

# ---- estágio 1: compilar ----
FROM golang:1.24-alpine AS build
WORKDIR /src

# Copia só go.mod/go.sum primeiro: enquanto as dependências não mudarem,
# o Docker reaproveita esta camada do cache e o build fica rápido.
COPY go.mod go.sum ./
RUN go mod download

COPY . .
# CGO_ENABLED=0 → binário estático, roda numa imagem sem libc.
RUN CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o /out/api ./cmd/api
# Pasta de uploads já criada aqui: o estágio final não tem shell para mkdir.
RUN mkdir -p /out/data/uploads

# ---- estágio 2: rodar ----
# distroless: sem shell, sem gerenciador de pacotes — menos superfície de ataque.
FROM gcr.io/distroless/static-debian12:nonroot
COPY --from=build /out/api /api
# A imagem roda como "nonroot" (uid 65532). Um volume novo herda o dono da
# pasta da imagem na primeira montagem — por isso o --chown aqui.
COPY --from=build --chown=65532:65532 /out/data /data
ENV UPLOAD_DIR=/data/uploads
USER nonroot
EXPOSE 8080
ENTRYPOINT ["/api"]
