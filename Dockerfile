FROM node:20-slim

WORKDIR /app

# Install standard dependencies
COPY package*.json ./
RUN npm ci --omit=dev

# Copy source code
COPY . .

# Set environment
ENV NODE_ENV=production
ENV PORT=3000
EXPOSE 3000

CMD ["node", "server.js"]
