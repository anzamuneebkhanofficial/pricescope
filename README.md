# PriceScope — Universal Web Scraping & Competitor Intelligence Platform

PriceScope is an open, modern, and universal web scraping and competitor monitoring platform. It allows anyone to monitor competitor catalogs, extract live product and business data, track price fluctuations, and export clean datasets in one click—completely free of paid APIs or subscription proxies.

---

## 🌟 What Problem Does PriceScope Solve?

In the real world, businesses, market researchers, and freelancers need to monitor competitor websites. However, most commercial scraping tools are expensive, require paid proxies, or break whenever a website does not follow a standard e-commerce layout.

PriceScope solves this by providing:
1. **100% Free & Self-Hosted**: No subscription fees, no paid API keys.
2. **True Raw Data Preservation**: Data is saved exactly as it appears on the target site. If a store lists prices in Pakistani Rupee (PKR), Indian Rupee (INR), US Dollar (USD), Euro (EUR), or British Pound (GBP), it is preserved and displayed in its exact original currency and amount without unwanted currency conversions.
3. **Domain-Agnostic Extraction**: Works on traditional e-commerce stores, modern headless storefronts, online academies/courses (e.g., CodeWithHarry), blogs, business directories, and service listings.
4. **Lightweight & High Speed**: Built-in memory and stream optimizations protect your system RAM and CPU, allowing even massive 20MB commercial pages to parse in under 3 seconds without freezing your computer.
5. **Zero Duplicate Bloat**: Smart database deduplication ensures that even if products appear across multiple sale or collection pages, they are saved cleanly without cluttering your database.

---

## 🚀 Key Features

- **Multi-Mode Scraping Engine**:
  - **Entire Website Crawling**: Crawls across the competitor's website with user-controlled page limits (e.g., 10, 20, 50, 100, up to 5,000 pages).
  - **Specific Page**: Scrapes all entity cards, courses, or products listed directly on a single URL.
  - **Category / Collection**: Crawls paginated product listings automatically.
  - **Section Filter**: Crawls only URLs matching a specific keyword or path pattern (e.g., `/collections/lawn/`).
  - **Single Product**: Deep scrape of a single target item endpoint.
- **Smart Duplicate Prevention**:
  - Automatically identifies whether an item has already been scraped for this competitor.
  - Records price history observations if the price changes over time, without creating duplicate product records.
- **1-Click Multi-Format Export**:
  - Export your scraped catalog directly to **CSV**, formatted **Excel (XLSX)**, or structured **JSON** for lead generation, market research, or inventory analysis.
- **Dynamic Attribute Inspector**:
  - View full descriptions, custom tags, original specifications, stock statuses, and raw JSON data inside an interactive inspection modal.
- **Enterprise-Grade Security**:
  - Server-Side Request Forgery (SSRF) guard prevents crawling private IP ranges, loopback addresses (`127.0.0.1`), or cloud metadata endpoints.
  - 24-hour absolute session duration with automatic logout protection.

---

## 🛠️ Technology Stack

### Frontend
- **Framework**: Next.js 16 (App Router)
- **UI Library**: React 19
- **Styling**: Tailwind CSS
- **Icons**: Lucide React
- **Auth Client**: Better Auth React Client

### Backend
- **Server**: Node.js & Express (ES Modules)
- **HTML Parsing**: Cheerio (DOM & CSS selector extraction)
- **Database**: MongoDB with Mongoose ODM
- **Authentication**: Better Auth with MongoDB Adapter (Secure session cookies)
- **Process Management**: Concurrently (One-command full-stack development startup)

---

## 📋 Prerequisites

Before running the project, make sure you have installed:
- **Node.js** (v18 or higher recommended)
- **MongoDB** (Local instance running at `mongodb://127.0.0.1:27017` or a MongoDB Atlas connection string)
- **Git**

---

## ⚙️ Environment Configuration

### 1. Backend (`backend/.env`)
Create a `.env` file in the `backend/` directory:
```env
NODE_ENV=development
PORT=5000

# MongoDB connection string
MONGODB_URI=mongodb://127.0.0.1:27017/pricescope

# Better Auth Secret (minimum 32 random characters)
BETTER_AUTH_SECRET=pricescope_super_secret_development_key_minimum_32_characters_12345
BETTER_AUTH_URL=http://localhost:5000

# Frontend URL & CORS
APP_URL=http://localhost:3000
CORS_ORIGIN=http://localhost:3000
```

### 2. Frontend (`frontend/.env.local`)
Create a `.env.local` file in the `frontend/` directory:
```env
NEXT_PUBLIC_API_URL=http://localhost:5000
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

---

## 💻 Getting Started (How to Run)

### One-Command Startup (Recommended)
You can start both the backend server and frontend development application together with a single command from the project root folder:

```bash
# In the root directory (webs_srac):
npm run dev
```

This starts:
- **Backend API**: `http://localhost:5000`
- **Frontend Web App**: `http://localhost:3000`

---

## 📖 Step-by-Step User Guide

### Step 1: Sign In or Create an Account
1. Open your browser and go to `http://localhost:3000`.
2. Click **Sign In** or **Get Started**.
3. Create your account or sign in with your email and password. Your session remains securely active for 24 hours.

### Step 2: Add a Competitor
1. Navigate to the **Competitors** tab in the navigation bar.
2. Click **Add Competitor**.
3. Provide the competitor name and base domain (for example, `mariab.pk` or `books.toscrape.com`).
4. PriceScope isolates all data by competitor to keep your datasets organized.

### Step 3: Launch a Scraping Task
1. Navigate to the **Scraping Tasks** tab.
2. Click **+ Launch Scraping Task**.
3. Select your competitor from the dropdown.
4. Choose your desired **Scraping Scope**:
   - *Mode 1: Entire Website Crawling*
   - *Mode 2: Specific Page*
   - *Mode 3: Category with Pagination*
   - *Mode 4: Section with URL Pattern*
   - *Mode 5: Single Product*
5. Enter the target URL and choose your **Crawl Page Limit** (e.g., 10, 50, 100 pages, or enter any custom number).
6. Click **Launch Task**. The engine immediately extracts products, filters out bloat, prevents duplicates, and saves fresh items to your workspace.

### Step 4: Explore and Export Extracted Data
1. Navigate to the **Scraped Products** tab.
2. Filter items by competitor or search by keyword.
3. Click **View** on any item to open the **Data Inspector** and view original prices, clean currency labels, images, stock availability, and extracted specifications.
4. Use the top export buttons to download your data as **CSV**, **Excel (XLSX)**, or **JSON**.

---

## 🧪 Testing

To run the backend test suite verifying the crawler, product extractor, and SSRF validator:

```bash
cd backend
npm test
```

All 12 test suites run natively using the Node.js test runner.

---

## 🛡️ License

This project is built for competitor intelligence and educational web extraction. Please ensure you comply with the terms of service and robots policies of websites you scrape.
