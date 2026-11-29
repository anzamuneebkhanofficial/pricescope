import { Router } from "express";

const router = Router();

router.get("/", (req, res) => {
  res.json({
    success: true,
    data: {
      status: "healthy",
      service: "PriceScope API",
      timestamp: new Date().toISOString(),
      uptimeSeconds: Math.floor(process.uptime()),
    },
    message: "API service operational.",
  });
});

export default router;
