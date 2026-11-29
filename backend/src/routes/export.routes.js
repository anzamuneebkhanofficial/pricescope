import { Router } from "express";
import * as xlsx from "xlsx";
import { ScrapedItem } from "../models/ScrapedItem.js";
import { Competitor } from "../models/Competitor.js";
import { requireAuth } from "../middleware/auth.middleware.js";

const router = Router();
router.use(requireAuth);

function cleanDecimal(val) {
  if (val === null || val === undefined) return "";
  if (typeof val === "object" && val.$numberDecimal) return val.$numberDecimal;
  return val.toString();
}

async function getExportDataset(userId, query) {
  const filter = { userId };
  if (query.competitorId) filter.competitorId = query.competitorId;
  if (query.taskId) filter.taskId = query.taskId;

  const items = await ScrapedItem.find(filter)
    .populate("competitorId", "name domain")
    .sort({ scrapedAt: -1 })
    .lean();

  return items.map((i) => ({
    "Product Title": i.title,
    "Price": cleanDecimal(i.price),
    "Currency": i.currency || "USD",
    "Availability": i.availability || "Unknown",
    "Competitor": i.competitorId?.name || "Unknown",
    "Domain": i.competitorId?.domain || "",
    "Source URL": i.sourceUrl,
    "Scraped At": i.scrapedAt ? new Date(i.scrapedAt).toISOString() : "",
  }));
}

// GET /api/v1/export/csv
router.get("/csv", async (req, res, next) => {
  try {
    const dataset = await getExportDataset(req.user.id, req.query);
    if (dataset.length === 0) {
      return res.status(404).send("No data found for this export request.");
    }

    const headers = Object.keys(dataset[0]);
    const csvLines = [headers.join(",")];

    for (const row of dataset) {
      const line = headers.map((h) => {
        const val = String(row[h] || "").replace(/"/g, '""');
        return `"${val}"`;
      });
      csvLines.push(line.join(","));
    }

    const csvContent = "\uFEFF" + csvLines.join("\r\n"); // UTF-8 BOM for Excel
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", 'attachment; filename="competitor-scraped-data.csv"');
    res.send(csvContent);
  } catch (error) {
    next(error);
  }
});

// GET /api/v1/export/excel
router.get("/excel", async (req, res, next) => {
  try {
    const dataset = await getExportDataset(req.user.id, req.query);
    if (dataset.length === 0) {
      return res.status(404).send("No data found for this export request.");
    }

    const workbook = xlsx.utils.book_new();
    const worksheet = xlsx.utils.json_to_sheet(dataset);
    xlsx.utils.book_append_sheet(workbook, worksheet, "Competitor Data");

    const buffer = xlsx.write(workbook, { type: "buffer", bookType: "xlsx" });
    res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    res.setHeader("Content-Disposition", 'attachment; filename="competitor-scraped-data.xlsx"');
    res.send(buffer);
  } catch (error) {
    next(error);
  }
});

// GET /api/v1/export/json
router.get("/json", async (req, res, next) => {
  try {
    const dataset = await getExportDataset(req.user.id, req.query);
    res.setHeader("Content-Type", "application/json");
    res.setHeader("Content-Disposition", 'attachment; filename="competitor-scraped-data.json"');
    res.send(JSON.stringify(dataset, null, 2));
  } catch (error) {
    next(error);
  }
});

export default router;
