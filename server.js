require('dotenv').config();
const express = require('express');
const axios = require('axios');
const cheerio = require('cheerio');
const cors = require('cors');
const rateLimit = require('express-rate-limit');

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json());

// Rate limiting (max 100 requests every 15 minutes)
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  message: {
    status: 429,
    message: "Too many requests, please try again later."
  }
});

// Apply rate limiter to all routes
app.use(limiter);

/**
 * RapidAPI Middleware
 * Ensures the request is coming from RapidAPI by checking the Proxy Secret.
 * You should set RAPIDAPI_PROXY_SECRET in your .env file.
 */
app.use((req, res, next) => {
  // If we are in development, skip this check
  if (process.env.NODE_ENV === 'development') {
    return next();
  }

  const proxySecret = req.headers['x-rapidapi-proxy-secret'];
  if (proxySecret && proxySecret === process.env.RAPIDAPI_PROXY_SECRET) {
     next();
  } else {
    console.warn(`Unauthorized access attempt from ${req.ip}`);
    res.status(403).json({ 
       error: "Forbidden", 
       message: "This API is protected. Please use the RapidAPI marketplace to access it." 
    });
  }
});

/**
 * Scrape Instagram profile data
 * @param {string} username 
 */
async function scrapeInstagram(username) {
  try {
    const url = `https://www.instagram.com/${username}/`;

    // We use a realistic User-Agent to avoid immediate block
    const response = await axios.get(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 16_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.5 Mobile/15E148 Safari/604.1',
        'Accept-Language': 'en-US,en;q=0.9',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8',
      },
      timeout: 10000
    });

    const $ = cheerio.load(response.data);

    // Look for OG meta tags (most stable source)
    // Example description: "627M Followers, 500 Following, 3,612 Posts - See Instagram photos and videos from Cristiano Ronaldo (@cristiano)"
    const ogDescription = $('meta[property="og:description"]').attr('content');
    const ogImage = $('meta[property="og:image"]').attr('content');
    const ogTitle = $('meta[property="og:title"]').attr('content') || "";

    // Sometimes Instagram has schema.json
    const schemaData = $('script[type="application/ld+json"]').html();
    let verified = false;
    let bio = "";

    if (schemaData) {
      try {
        const json = JSON.parse(schemaData);
        // Schema usually contains more clean info
        if (json && json.mainEntityofPage) {
          // Basic check for verified (often implicitly in title or metadata)
        }
      } catch (e) { }
    }

    if (!ogDescription) {
      // Check if page content mentions login (likely redirect)
      if (response.data.includes('login') || response.data.includes('Check in')) {
        throw new Error('Rate limit hit or login required by Instagram');
      }
      throw new Error('User not found or profile is private/hidden');
    }

    // Extraction using REGEX for Followers, Following, Posts
    // Note: Numbers can be 1,234, 1.2M, 1.2B etc.
    const followerMatch = ogDescription.match(/([\d.,KMB]+)\s+Followers/);
    const followingMatch = ogDescription.match(/([\d.,KMB]+)\s+Following/);
    const postsMatch = ogDescription.match(/([\d.,KMB]+)\s+Posts/);

    const followersRaw = followerMatch ? followerMatch[1] : "0";
    const followingRaw = followingMatch ? followingMatch[1] : "0";
    const postsRaw = postsMatch ? postsMatch[1] : "0";

    // Convert short formatting (K, M, B) back to numbers roughly
    const parseNumber = (str) => {
      let num = parseFloat(str.replace(/,/g, ''));
      if (str.includes('K')) num *= 1000;
      if (str.includes('M')) num *= 1000000;
      if (str.includes('B')) num *= 1000000000;
      return Math.floor(num);
    };

    // Extract name/bio part
    // The profile name is usually in the title: "Cristiano Ronaldo (@cristiano) • Instagram photos and videos"
    const nameMatch = ogTitle.match(/(.*)\s+\(@/);
    const fullName = nameMatch ? nameMatch[1].trim() : username;

    // Check verified status (usually found in titles or can be guessed from large follower count + specific keywords)
    // In meta tags, sometimes it's not explicitly stated. 
    // However, some OG titles include "Verified" or specific badges.
    // As a fallback, we'll try to find "Verified" in the HTML response.
    verified = response.data.toLowerCase().includes('verified') || ogTitle.includes('Verified');

    return {
      username,
      fullName,
      followers: parseNumber(followersRaw),
      followers_formatted: followersRaw,
      verified: verified,
      profilePic: ogImage || "",
    };

  } catch (error) {
    if (error.response && error.response.status === 404) {
      throw new Error('User not found');
    }
    if (error.response && error.response.status === 429) {
      throw new Error('Instagram rate limit exceeded');
    }
    throw error;
  }
}

// API Route
app.get('/api/instagram', async (req, res) => {
  const { username } = req.query;

  if (!username) {
    return res.status(400).json({ error: "Username query parameter is required." });
  }

  try {
    const data = await scrapeInstagram(username);
    res.json(data);
  } catch (error) {
    console.error(`Error scraping ${username}:`, error.message);

    let status = 500;
    if (error.message === 'User not found') status = 404;
    if (error.message.includes('rate limit') || error.message.includes('login')) status = 429;

    res.status(status).json({
      error: error.message,
      hint: status === 429 ? "Instagram is blocking requests. Please wait or use a VPN/Proxy." : null
    });
  }
});

// Bulk API Route
app.post('/api/instagram/bulk', async (req, res) => {
  const { usernames } = req.body;

  if (!usernames || !Array.isArray(usernames)) {
    return res.status(400).json({ error: "usernames must be an array in the request body." });
  }

  console.log(`Starting bulk scrape for ${usernames.length} users...`);
  const results = [];

  for (const username of usernames) {
    try {
      // Add a small delay (2 seconds) between scrapes to be polite to Instagram
      if (results.length > 0) {
        await new Promise(resolve => setTimeout(resolve, 2000));
      }
      
      const data = await scrapeInstagram(username);
      results.push({ success: true, data });
    } catch (error) {
      console.error(`Bulk Error for ${username}:`, error.message);
      results.push({ success: false, username, error: error.message });
      
      // If we hit a rate limit, stop the bulk process
      if (error.message.includes('rate limit') || error.message.includes('login')) {
         break;
      }
    }
  }

  res.json({
    total: usernames.length,
    processed: results.length,
    results
  });
});

// Welcome Route
app.get('/', (req, res) => {
  res.send('Instagram Scraper API is running. Use /api/instagram?username=YOUR_USERNAME');
});

// Starting server
app.listen(PORT, () => {
  console.log(`Server is running on http://localhost:${PORT}`);
  console.log(`Example: http://localhost:${PORT}/api/instagram?username=cristiano`);
});
