const express = require("express");
const cors = require("cors");
const fs = require("fs").promises;
const path = require("path");
require("dotenv").config();

const app = express();
const PORT = process.env.PORT || 5000;
const TMDB_BASE_URL = "https://api.themoviedb.org/3";
const WATCHLIST_FILE = path.join(__dirname, "watchlist.json");

app.use(cors());
app.use(express.json());

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isRetryableNetworkError(err) {
  const retryableCodes = new Set([
    "ECONNRESET",
    "ETIMEDOUT",
    "ECONNREFUSED",
    "EAI_AGAIN",
    "UND_ERR_SOCKET",
    "UND_ERR_CONNECT_TIMEOUT",
  ]);
  const code = err?.code || err?.cause?.code;
  return Boolean(code && retryableCodes.has(code));
}

function logError(label, err) {
  console.error(`${label}:`, err.message);
  if (err.cause) {
    console.error("Underlying cause:", err.cause);
  }
}

// Helper: Read watchlist.json
async function readWatchlist() {
  try {
    const data = await fs.readFile(WATCHLIST_FILE, "utf8");
    return JSON.parse(data);
  } catch (err) {
    if (err.code === "ENOENT") {
      await fs.writeFile(WATCHLIST_FILE, "[]", "utf8");
      return [];
    }
    throw err;
  }
}

// Helper: Write watchlist.json
async function writeWatchlist(items) {
  await fs.writeFile(WATCHLIST_FILE, JSON.stringify(items, null, 2), "utf8");
}

// Helper: Format movie list items
function formatMovie(movie) {
  return {
    id: movie.id,
    title: movie.title,
    overview: movie.overview || "No description available.",
    releaseDate: movie.release_date || "N/A",
    rating: movie.vote_average ? Number(movie.vote_average.toFixed(1)) : 0,
    posterUrl: movie.poster_path
      ? `https://image.tmdb.org/t/p/w500${movie.poster_path}`
      : "https://via.placeholder.com/500x750?text=No+Poster",
    backdropUrl: movie.backdrop_path
      ? `https://image.tmdb.org/t/p/original${movie.backdrop_path}`
      : null,
  };
}

// Helper: Fetch from TMDB safely (supports both v3 API key and v4 Bearer token + retries)
async function tmdbFetch(endpoint, maxAttempts = 3) {
  const token = (process.env.TMDB_API_KEY || "").trim();
  if (!token) {
    throw new Error("TMDB_API_KEY is missing in .env");
  }

  const isBearerToken = token.length > 60;
  const separator = endpoint.includes("?") ? "&" : "?";
  const url = isBearerToken
    ? `${TMDB_BASE_URL}${endpoint}`
    : `${TMDB_BASE_URL}${endpoint}${separator}api_key=${encodeURIComponent(token)}`;

  const headers = isBearerToken
    ? { Authorization: `Bearer ${token}`, Accept: "application/json" }
    : { Accept: "application/json" };

  let lastError;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const response = await fetch(url, { headers });
      if (!response.ok) {
        const errorBody = await response.text().catch(() => "");
        throw new Error(
          `TMDB request failed with status ${response.status}${errorBody ? `: ${errorBody}` : ""}`
        );
      }
      return await response.json();
    } catch (err) {
      lastError = err;
      if (!isRetryableNetworkError(err) || attempt === maxAttempts) {
        throw err;
      }
      await sleep(300 * attempt);
    }
  }

  throw lastError;
}

// GET /api/genres — Get official movie genres
app.get("/api/genres", async (req, res) => {
  try {
    const data = await tmdbFetch("/genre/movie/list?language=en-US");
    res.json({ genres: data.genres || [] });
  } catch (err) {
    logError("Error fetching genres", err);
    res.status(502).json({
      error: "Failed to load genres",
      details: err.cause?.code || err.message,
    });
  }
});

// GET /api/movies/trending — Trending movies for Home page & Hero backdrops
app.get("/api/movies/trending", async (req, res) => {
  try {
    const data = await tmdbFetch("/trending/movie/week");
    const movies = (data.results || []).map(formatMovie);
    res.json({ movies });
  } catch (err) {
    logError("Error fetching trending movies", err);
    res.status(502).json({
      error: "Failed to load trending movies",
      details: err.cause?.code || err.message,
    });
  }
});

// GET /api/movies/genre/:genreId — Filter movies by genre
app.get("/api/movies/genre/:genreId", async (req, res) => {
  const { genreId } = req.params;
  try {
    const data = await tmdbFetch(
      `/discover/movie?with_genres=${encodeURIComponent(genreId)}&sort_by=popularity.desc`
    );
    const movies = (data.results || []).map(formatMovie);
    res.json({ movies });
  } catch (err) {
    logError("Error fetching genre movies", err);
    res.status(502).json({
      error: "Failed to load movies for this genre",
      details: err.cause?.code || err.message,
    });
  }
});

// GET /api/movies/search?q=inception — Search movies
app.get("/api/movies/search", async (req, res) => {
  const query = (req.query.q || "").trim();
  if (!query) {
    return res.status(400).json({ error: "Search query 'q' is required" });
  }
  try {
    const data = await tmdbFetch(
      `/search/movie?query=${encodeURIComponent(query)}`
    );
    const movies = (data.results || []).map(formatMovie);
    res.json({ movies });
  } catch (err) {
    logError("Error searching movies", err);
    res.status(502).json({
      error: "Failed to search movies",
      details: err.cause?.code || err.message,
    });
  }
});

// GET /api/movies/:id/details — Full movie details (runtime, cast, reviews)
app.get("/api/movies/:id/details", async (req, res) => {
  const movieId = Number(req.params.id);
  if (!Number.isInteger(movieId) || movieId <= 0) {
    return res.status(400).json({ error: "Invalid movie ID" });
  }

  try {
    const [movieResult, creditsResult, reviewsResult] =
      await Promise.allSettled([
        tmdbFetch(`/movie/${movieId}?language=en-US`),
        tmdbFetch(`/movie/${movieId}/credits?language=en-US`),
        tmdbFetch(`/movie/${movieId}/reviews?language=en-US`),
      ]);

    if (movieResult.status !== "fulfilled") {
      throw movieResult.reason;
    }

    const data = movieResult.value;
    const creditsData =
      creditsResult.status === "fulfilled" ? creditsResult.value : {};
    const reviewsData =
      reviewsResult.status === "fulfilled" ? reviewsResult.value : {};

    const runtimeMinutes = Number(data.runtime) || 0;
    const hours = Math.floor(runtimeMinutes / 60);
    const mins = runtimeMinutes % 60;
    const formattedRuntime =
      runtimeMinutes > 0 ? `${hours}h ${mins}m` : "N/A";

    const cast = Array.isArray(creditsData.cast)
      ? creditsData.cast.slice(0, 8).map((actor) => ({
          name: actor.name || "Unknown Actor",
          character: actor.character || "Cast",
          profileUrl: actor.profile_path
            ? `https://image.tmdb.org/t/p/w185${actor.profile_path}`
            : "https://via.placeholder.com/185x278?text=No+Photo",
        }))
      : [];

    const reviews = Array.isArray(reviewsData.results)
      ? reviewsData.results.slice(0, 3).map((review) => ({
          author: review.author || "Viewer",
          rating: review.author_details?.rating ?? null,
          content: review.content || "",
          createdAt: review.created_at ? review.created_at.slice(0, 10) : "",
        }))
      : [];

    res.json({
      id: data.id,
      title: data.title,
      tagline: data.tagline || "",
      overview: data.overview || "No description available.",
      releaseDate: data.release_date || "N/A",
      rating: data.vote_average ? Number(data.vote_average.toFixed(1)) : 0,
      runtime: formattedRuntime,
      genres: Array.isArray(data.genres) ? data.genres.map((g) => g.name) : [],
      posterUrl: data.poster_path
        ? `https://image.tmdb.org/t/p/w500${data.poster_path}`
        : "https://via.placeholder.com/500x750?text=No+Poster",
      backdropUrl: data.backdrop_path
        ? `https://image.tmdb.org/t/p/original${data.backdrop_path}`
        : null,
      cast,
      reviews,
    });
  } catch (err) {
    logError("Error fetching movie details", err);
    res.status(502).json({
      error: "Failed to load movie details",
      details: err.cause?.code || err.message,
    });
  }
});

// Watchlist CRUD routes
app.get("/api/watchlist", async (req, res) => {
  try {
    const watchlist = await readWatchlist();
    res.json({ watchlist });
  } catch (err) {
    logError("Error reading watchlist", err);
    res.status(500).json({ error: "Failed to load watchlist" });
  }
});

app.post("/api/watchlist", async (req, res) => {
  const { id, title, posterUrl, rating, releaseDate, overview } = req.body;
  if (!id || !title) {
    return res.status(400).json({ error: "Movie id and title are required" });
  }
  try {
    const watchlist = await readWatchlist();
    if (watchlist.some((item) => Number(item.id) === Number(id))) {
      return res.status(409).json({ error: "Already in watchlist" });
    }
    const newItem = {
      id: Number(id),
      title,
      posterUrl:
        posterUrl || "https://via.placeholder.com/500x750?text=No+Poster",
      rating: rating || 0,
      releaseDate: releaseDate || "N/A",
      overview: overview || "",
      status: "Watch Later",
      addedAt: new Date().toISOString(),
    };
    watchlist.unshift(newItem);
    await writeWatchlist(watchlist);
    res.status(201).json({ item: newItem, watchlist });
  } catch (err) {
    logError("Error adding to watchlist", err);
    res.status(500).json({ error: "Failed to add to watchlist" });
  }
});

app.patch("/api/watchlist/:id", async (req, res) => {
  const movieId = Number(req.params.id);
  const { status } = req.body;
  if (!["Watch Later", "Watched"].includes(status)) {
    return res.status(400).json({ error: "Invalid status" });
  }
  try {
    const watchlist = await readWatchlist();
    const target = watchlist.find((item) => Number(item.id) === movieId);
    if (!target) return res.status(404).json({ error: "Not found" });
    target.status = status;
    await writeWatchlist(watchlist);
    res.json({ item: target, watchlist });
  } catch (err) {
    logError("Error updating watchlist status", err);
    res.status(500).json({ error: "Failed to update status" });
  }
});

app.delete("/api/watchlist/:id", async (req, res) => {
  const movieId = Number(req.params.id);
  try {
    const watchlist = await readWatchlist();
    const filtered = watchlist.filter((item) => Number(item.id) !== movieId);
    await writeWatchlist(filtered);
    res.json({ message: "Removed", watchlist: filtered });
  } catch (err) {
    logError("Error removing from watchlist", err);
    res.status(500).json({ error: "Failed to remove item" });
  }
});

app.listen(PORT, () => {
  console.log(`RK genres server running on http://localhost:${PORT}`);
});