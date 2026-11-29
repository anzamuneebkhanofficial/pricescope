import app from "./app.js";
import { connectDatabase } from "./src/config/db.js";
import { recoverInterruptedTasks } from "./src/services/scraper/taskRunner.js";

const PORT = process.env.PORT || 5000;

async function bootstrap() {
  try {
    await connectDatabase();
    await recoverInterruptedTasks();
    app.listen(PORT, () => {
      console.log(`[PriceScope API] Running locally on http://localhost:${PORT}`);
    });
  } catch (error) {
    console.error("[PriceScope API] Failed to start server:", error);
    process.exit(1);
  }
}

bootstrap();
