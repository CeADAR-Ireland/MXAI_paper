.PHONY: test test-backend test-frontend test-xai test-integration

test: test-backend test-frontend test-xai

test-backend:
	cd backend && npm run test:unit

test-frontend:
	cd frontend && npm test

test-xai:
	@echo "xai-services: no test suite yet (tracked separately)"
