# Instagram Scraper API (Node.js + Express)

A simple REST API to fetch public Instagram profile details including follower count, following count, post count, verified status, and bio.

## Requirements

- Node.js (v14 or higher)
- npm

## Installation

1.  **Clone or Open** the project folder.
2.  **Install dependencies**:
    ```bash
    npm install
    ```
3.  **Setup environment**:
    Create a `.env` file in the root directory (already included):
    ```env
    PORT=3000
    ```

## Running the Server

Start the local server:
```bash
npm start
```
The server will be available at `http://localhost:3000`.

## API Documentation

### GET `/api/instagram`

Fetches profile data for a specific username.

**Query Parameters:**
- `username` (required): The Instagram handle (e.g., `cristiano`).

**Example Request:**
```bash
curl "http://localhost:3000/api/instagram?username=cristiano"
```

### POST `/api/instagram/bulk`

Fetches data for multiple usernames at once.

**Body (JSON format):**
```json
{
  "usernames": ["cristiano", "leomessi", "therock"]
}
```

**Example Request:**
```bash
curl -X POST http://localhost:3000/api/instagram/bulk \
     -H "Content-Type: application/json" \
     -d '{"usernames": ["cristiano", "leomessi"]}'
```

**Features of Bulk Mode:**
- **Automatic Delay**: Includes a 2-second delay between each request to prevent Instagram from blocking your IP.
- **Fail-safe**: If Instagram blocks the request half-way through, the API returns the results processed *so far* with detailed error messages.

**Example Response:**
```json
{
  "username": "cristiano",
  "fullName": "Cristiano Ronaldo",
  "followers": 627000000,
  "followers_formatted": "627M",
  "following": 500,
  "posts": 3612,
  "verified": true,
  "bio": "See Instagram photos and videos from Cristiano Ronaldo (@cristiano)",
  "profilePic": "https://..."
}
```

## Features & Error Handling

- **Rate Limiting**: Includes basic rate limiting (100 requests per 15 minutes) to protect your IP from being flagged by Instagram.
- **User Not Found**: Returns a `404` status with a descriptive message.
- **Privacy/Login Wall**: Instagram occasionally redirects to a login page if too many requests are detected from the same IP. The API handles this by returning a `429` error with a hint.

## Tech Stack

- **Express**: Web server framework.
- **Axios**: HTTP client for fetching the Instagram page.
- **Cheerio**: HTML parsing library.
- **Cors**: Cross-Origin Resource Sharing.
- **dotenv**: Environment variable management.
- **express-rate-limit**: Middleware for rate limiting.

---
**Disclaimer**: This project is for educational purposes. Scraping Instagram's website might violate their Terms of Service. Use responsibly.
