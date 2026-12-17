import mongoose from "mongoose";

export async function waitForMongoConnection(timeoutMs = 15000) {
  const start = Date.now();
  while (
    mongoose.connection.readyState !== 1 &&
    Date.now() - start < timeoutMs
  ) {
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
}
