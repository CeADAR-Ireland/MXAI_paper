import nock from "nock";

// Mock initStorage to prevent MinIO connection during tests
jest.mock("../../utils/initStorage", () => ({
  initStorage: jest.fn().mockResolvedValue(undefined),
}));

beforeAll(() => {
  // Allow all localhost connections — supertest uses random ports on 127.0.0.1
  nock.enableNetConnect();
});

afterAll(() => {
  if (!nock.isActive()) nock.activate();
  nock.enableNetConnect();
});
