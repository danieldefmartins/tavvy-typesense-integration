FROM node:22-alpine

WORKDIR /app

# Copy package files
COPY package*.json ./

# Install dependencies
RUN npm install

# Copy source code
COPY . .

# Default command (can be overridden)
CMD ["npx", "tsx", "sync-service.ts", "countries", "US"]
