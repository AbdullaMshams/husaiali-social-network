# Backend Dockerfile - Multi-stage build for Go application
# Stage 1: Build
FROM golang:alpine AS builder

# Install build dependencies (needed for sqlite3)
RUN apk add --no-cache gcc musl-dev

# Allow Go toolchain to download newer versions if needed
ENV GOTOOLCHAIN=auto

# Set working directory
WORKDIR /app

# Copy go.mod and go.sum from root (they're at project root level)
COPY go.mod go.sum ./

# Download dependencies
RUN go mod download

# Copy the backend source code
COPY backend/ ./backend/

# Build the application
# CGO is required for sqlite3
RUN CGO_ENABLED=1 GOOS=linux go build -a -ldflags '-linkmode external -extldflags "-static"' -o main ./backend

# Stage 2: Production
FROM alpine:latest

# Install ca-certificates for HTTPS requests
RUN apk --no-cache add ca-certificates

WORKDIR /app

# Copy the binary from builder
COPY --from=builder /app/main .

# Copy migrations
COPY backend/pkg/db/migrations/sqlite ./backend/pkg/db/migrations/sqlite

# Create uploads directory
RUN mkdir -p uploads

# Create data directory for SQLite database
RUN mkdir -p data

# Expose port
EXPOSE 8082

# Set environment variables
ENV PORT=8082
ENV DB_PATH=./data/social-network.db
ENV MIGRATION_PATH=./backend/pkg/db/migrations/sqlite

# Run the binary
CMD ["./main"]
