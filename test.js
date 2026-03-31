const axios = require('axios');
const cheerio = require('cheerio');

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
    const ogDescription = $('meta[property="og:description"]').attr('content');
    const ogImage = $('meta[property="og:image"]').attr('content');
    const ogTitle = $('meta[property="og:title"]').attr('content') || "";
    
    if (!ogDescription) {
      if (response.data.includes('login') || response.data.includes('Check in')) {
        throw new Error('Rate limit hit or login required by Instagram');
      }
      throw new Error('User not found or profile is private/hidden');
    }

    const followerMatch = ogDescription.match(/([\d.,KMB]+)\s+Followers/);
    const followingMatch = ogDescription.match(/([\d.,KMB]+)\s+Following/);
    const postsMatch = ogDescription.match(/([\d.,KMB]+)\s+Posts/);

    const followersRaw = followerMatch ? followerMatch[1] : "0";
    const followingRaw = followingMatch ? followingMatch[1] : "0";
    const postsRaw = postsMatch ? postsMatch[1] : "0";

    const parseNumber = (str) => {
        let num = parseFloat(str.replace(/,/g, ''));
        if (str.includes('K')) num *= 1000;
        if (str.includes('M')) num *= 1000000;
        if (str.includes('B')) num *= 1000000000;
        return Math.floor(num);
    };

    const nameMatch = ogTitle.match(/(.*)\s+\(@/);
    const fullName = nameMatch ? nameMatch[1].trim() : username;
    const verified = response.data.toLowerCase().includes('verified') || ogTitle.toLowerCase().includes('verified');

    return {
      username,
      fullName,
      followers: parseNumber(followersRaw),
      followers_formatted: followersRaw,
      following: parseNumber(followingRaw),
      posts: parseNumber(postsRaw),
      verified: verified,
      bio: ogDescription.split(' - ')[1] || "",
      profilePic: ogImage || "",
    };

  } catch (error) {
     console.error("Scraper failed:", error.message);
  }
}

scrapeInstagram('cristiano').then(data => console.log(JSON.stringify(data, null, 2)));
