# XAI Management API

> Production-ready RESTful API for managing XAI Explanations

[![Node.js](https://img.shields.io/badge/Node.js-18+-green.svg)](https://nodejs.org/)
[![MongoDB](https://img.shields.io/badge/MongoDB-7.0+-green.svg)](https://www.mongodb.com/)
---

## 🚀 Quick Start

```bash
# Install dependencies
npm install

# Configure environment
cp .env.example .env

# Start the server
npm run dev
```

Server runs at: `http://localhost:3001`

---

## 📋 Table of Contents

- [Features](#features)
- [Architecture](#architecture)
- [Installation](#installation)
- [Project Structure](#project-structure)
- [Deployment](#deployment)
- [Scaling](#scaling)
- [Testing](#testing)
- [Contributing](#contributing)

---

## ✨ Features

### Core Features

✅ **RESTful API** - Full CRUD operations and Explanations  
✅ **Auto ID Generation** - Automatic ID generation (INT-XXXX, XAI-XXX)  
✅ **Search & Filtering** - Advanced search with pagination  
✅ **Version Tracking** - Explanation versioning system  
✅ **Status Management** - Processing, Explained, Canceled, Failed states

### Scalability Features

🚀 **Database Optimization** - Indexes, connection pooling, query optimization  
🚀 **Containerization** - Docker and Docker-compose configurations included  
🚀 **Load Balancing** - Multiple instances supported out of the box

### Production Features

🔒 **Security** - Helmet.js, CORS, rate limiting  
📊 **Monitoring** - Health checks, request logging  
🐛 **Error Handling** - Comprehensive error management  
✅ **Validation** - Input validation middleware  

---

## 🏗️ Architecture

## 📦 Installation

### Prerequisites

- Node.js 18+
- MongoDB 7.0+
- npm or yarn

### Local Development

```bash
# Clone repository
git clone <repository-url>
cd backend

# Install dependencies
npm install

# Create environment file
cp .env.example .env

# Edit environment variables
nano .env

# Start MongoDB (if not using Docker)
mongod

# Start development server
npm run dev
```

### Using Docker

```bash
# Start all services (API + MongoDB)
docker-compose up -d

# View logs
docker-compose logs -f api

# Stop services
docker-compose down
```

### Environment Variables

```env
# Server
NODE_ENV=development
PORT=3001

# Database
MONGODB_URI=mongodb://localhost:27017/xai_management

# CORS
CORS_ORIGIN=http://localhost:3000
```

---
### Base URL

```
http://localhost:3001
```

### Quick Examples

**Get all explanations:**

```bash
GET /v0/explanation?status=Explained&latest_only=true
```

**Cancel explanation:**

```bash
PATCH /v0/explanation/XAI-001/cancel
```

### Complete Documentation
---

## 📁 Project Structure

```
xai-api/
├── src/
│   ├── config/
│   │   └── database.js          # MongoDB configuration
│   ├── controllers/
│   │   └── explanation.controller.js
│   ├── models/
│   │   └── explanation.model.js  # Explanation schema
│   ├── routes/
│   │   ├── explanation.routes.js # Explanation endpoints
│   │   └── health.routes.js      # Health checks
│   ├── services/
│   │   └── explanation.service.js
│   ├── middleware/
│   │   ├── errorHandler.js       # Error handling
│   │   ├── validation.js         # Input validation
│   │   └── requestLogger.js      # Request logging
│   ├── utils/
│   │   ├── appError.js          # Custom error class
│   │   └── asyncHandler.js      # Async wrapper
│   └── server.js                # Application entry point
├── .env.example                 # Environment template
├── .gitignore
├── docker-compose.yml           # Docker Compose config
├── Dockerfile                   # Container image
├── package.json
└── README.md                    # This file
```

---

## 🚢 Deployment

### Docker Deployment

```bash
# Build image
docker build -t xai-api:latest .

# Run container
docker run -d \
  -p 3001:3001 \
  -e MONGODB_URI=mongodb://host:27017/xai_management \
  --name xai-api \
  xai-api:latest

# View logs
docker logs -f xai-api
```

### Production Checklist

- [ ] Set `NODE_ENV=production`
- [ ] Configure MongoDB connection string
- [ ] Set up proper CORS origins
- [ ] Enable rate limiting
- [ ] Configure monitoring
- [ ] Set up logging
- [ ] Configure backups
- [ ] Set up CI/CD pipeline

---

### Performance Optimizations

**Database:**

- ✅ Indexes on frequently queried fields
- ✅ Connection pooling (max 10 connections)
- ✅ Compound indexes for complex queries
- ✅ Text indexes for search functionality

**Application:**

- ✅ Stateless design (no session storage)
- ✅ Async error handling
- ✅ Request logging with minimal overhead
- ✅ Efficient query patterns

**Infrastructure:**

- ✅ Docker containerization
- ✅ Health check endpoints
- ✅ Graceful shutdown handling

### Scaling Thresholds

| Users    | Architecture       | Resources                   |
| -------- | ------------------ | --------------------------- |
| <10k     | Monolith           | 1-2 instances               |
| 10k-100k | Extract services   | 3-5 instances per service   |


---

## 🧪 Testing

```bash
# Run tests
npm test

# Watch mode
npm run test:watch

# Coverage
npm test -- --coverage
```

### Test Structure

```
tests/
├── unit/
│   ├── models/
│   ├── services/
│   └── controllers/
├── integration/
│   └── api/
└── e2e/
```

---

## 🎯 API Endpoints Summary

### Health

- `GET /health` - Service health status
- `GET /health/ready` - Readiness probe
- `GET /health/live` - Liveness probe

### Explanations

- `GET /v0/explanation` - Get all explanations
- `GET /v0/explanation/:id` - Get single explanation
- `POST /v0/explanation` - Create explanation
- `PUT /v0/explanation/:id` - Update explanation
- `PATCH /v0/explanation/:id/status` - Update status
- `PATCH /v0/explanation/:id/cancel` - Cancel processing
- `DELETE /v0/explanation/:id` - Delete explanation
- `GET /v0/explanation/stats` - Get statistics

---

## 🔒 Security

- ✅ Helmet.js for security headers
- ✅ CORS configuration
- ✅ Rate limiting (optional)
- ✅ Input validation
- ✅ MongoDB injection prevention
- ✅ Error messages sanitized

---

## 📈 Monitoring

### Health Checks

```bash
# Check if service is healthy
curl http://localhost:3001/health
```

### Metrics

Monitor these key metrics:

- Request rate
- Response time
- Error rate
- Database connection pool
- Memory usage
- CPU usage

---

## 🤝 Contributing

1. Fork the repository
2. Create feature branch (`git checkout -b feature/amazing-feature`)
3. Commit changes (`git commit -m 'Add amazing feature'`)
4. Push to branch (`git push origin feature/amazing-feature`)
5. Open Pull Request

---

## 📝 License

This project is licensed under the Apache 2 License - see the [LICENSE](LICENSE) file for details.

---

## 🙏 Acknowledgments

- Built with Express.js and MongoDB
- Optimized for horizontal scaling

---

## 📞 Support

For issues and questions:

- 📧 Email: ceadar@ucd.ie
---

**Version**: 1.0.0  
**Last Updated**: January 2026

Made with ❤️ for scalable XAI management
