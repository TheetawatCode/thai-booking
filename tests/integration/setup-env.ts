import { getTestDatabaseUrl } from "./test-database-url";

process.env["DATABASE_URL"] = getTestDatabaseUrl();
