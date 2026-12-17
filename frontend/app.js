const API_BASE_URL = "https://rk-genres-movie-app-1.onrender.com/api";

const heroBanner = document.getElementById("hero-banner");
const heroTitle = document.getElementById("hero-title");
const heroOverview = document.getElementById("hero-overview");
const heroDetailsBtn = document.getElementById("hero-details-btn");
const heroExploreBtn = document.getElementById("hero-explore-btn");
const genresList = document.getElementById("genres-list");
const sectionTitle = document.getElementById("section-title");
const statusMessage = document.getElementById("status-message");
const moviesGrid = document.getElementById("movies-grid");
const watchlistItemsEl = document.getElementById("watchlist-items");
const watchlistCountEl = document.getElementById("watchlist-count");
const navWatchlistCountEl = document.getElementById("nav-watchlist-count");
const searchForm = document.getElementById("search-form");
const searchInput = document.getElementById("search-input");
const homeLogo = document.getElementById("home-logo");
const navHome = document.getElementById("nav-home");
const navWatchlist = document.getElementById("nav-watchlist");
const movieModal = document.getElementById("movie-modal");
const modalClose = document.getElementById("modal-close");
const modalBody = document.getElementById("modal-body");

let watchlist = [];
let featuredMovie = null;
let currentMovies = [];

function escapeHtml(str = "") {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function setStatus(text) {
  statusMessage.textContent = text;
}

function updateHero(movie) {
  if (!movie) return;
  featuredMovie = movie;
  heroTitle.textContent = movie.title;
  heroOverview.textContent = movie.overview;
  if (movie.backdropUrl) {
    heroBanner.style.backgroundImage = `url("${movie.backdropUrl}")`;
  }
}

async function fetchGenres() {
  try {
    const res = await fetch(`${API_BASE}/genres`);
    const data = await res.json();
    const genres = data.genres || [];
    genresList.innerHTML = `<button class="genre-chip active" data-genre="all">All Trending</button>`;
    genres.forEach((genre) => {
      const btn = document.createElement("button");
      btn.className = "genre-chip";
      btn.dataset.genre = genre.id;
      btn.textContent = genre.name;
      btn.addEventListener("click", () => {
        document.querySelectorAll(".genre-chip").forEach((c) => c.classList.remove("active"));
        btn.classList.add("active");
        fetchMoviesByGenre(genre.id, genre.name);
      });
      genresList.appendChild(btn);
    });

    genresList.querySelector('[data-genre="all"]').addEventListener("click", (e) => {
      document.querySelectorAll(".genre-chip").forEach((c) => c.classList.remove("active"));
      e.target.classList.add("active");
      fetchTrendingMovies();
    });
  } catch (err) {
    console.error("Failed to load genres:", err);
  }
}

async function fetchTrendingMovies() {
  setStatus("Loading...");
  sectionTitle.textContent = "Trending Movies";
  try {
    const res = await fetch(`${API_BASE}/movies/trending`);
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Failed to load movies");
    currentMovies = data.movies || [];
    if (currentMovies.length > 0) updateHero(currentMovies[0]);
    renderMovies(currentMovies);
    setStatus(`${currentMovies.length} movies`);
  } catch (err) {
    moviesGrid.innerHTML = `<p>Could not load movies: ${escapeHtml(err.message)}</p>`;
    setStatus("Error");
  }
}

async function fetchMoviesByGenre(genreId, genreName) {
  setStatus("Loading...");
  sectionTitle.textContent = `${genreName} Movies`;
  try {
    const res = await fetch(`${API_BASE}/movies/genre/${genreId}`);
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Failed to load genre");
    currentMovies = data.movies || [];
    if (currentMovies.length > 0) updateHero(currentMovies[0]);
    renderMovies(currentMovies);
    setStatus(`${currentMovies.length} movies`);
  } catch (err) {
    moviesGrid.innerHTML = `<p>Error: ${escapeHtml(err.message)}</p>`;
    setStatus("Error");
  }
}

async function searchMovies(query) {
  setStatus("Searching...");
  sectionTitle.textContent = `Search Results for "${query}"`;
  try {
    const res = await fetch(`${API_BASE}/movies/search?q=${encodeURIComponent(query)}`);
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Search failed");
    currentMovies = data.movies || [];
    renderMovies(currentMovies);
    setStatus(`${currentMovies.length} results`);
  } catch (err) {
    moviesGrid.innerHTML = `<p>Search failed: ${escapeHtml(err.message)}</p>`;
    setStatus("Error");
  }
}

async function openMovieModal(movieId) {
  movieModal.classList.remove("hidden");
  modalBody.innerHTML = `<p class="loading-text">Loading movie details, cast, runtime, and reviews...</p>`;
  try {
    const res = await fetch(`${API_BASE}/movies/${movieId}/details`);
    const movie = await res.json();
    if (!res.ok) throw new Error(movie.error || "Could not load details");

    const saved = watchlist.some((item) => Number(item.id) === Number(movie.id));
    const castHtml = movie.cast.length
      ? movie.cast
          .map(
            (actor) => `
          <div class="cast-card">
            <img src="${actor.profileUrl}" alt="${escapeHtml(actor.name)}" />
            <div class="cast-info">
              <strong>${escapeHtml(actor.name)}</strong>
              <div class="character">${escapeHtml(actor.character)}</div>
            </div>
          </div>`
          )
          .join("")
      : `<p class="status-text">No cast information available.</p>`;

    const reviewsHtml = movie.reviews.length
      ? movie.reviews
          .map(
            (r) => `
          <div class="review-card">
            <div class="review-header">
              <strong>${escapeHtml(r.author)}</strong>
              <span>${r.rating ? `⭐ ${r.rating}/10` : ""} ${escapeHtml(r.createdAt)}</span>
            </div>
            <p class="review-content">${escapeHtml(r.content.slice(0, 380))}${r.content.length > 380 ? "..." : ""}</p>
          </div>`
          )
          .join("")
      : `<p class="status-text">No viewer reviews yet for this movie.</p>`;

    modalBody.innerHTML = `
      <div class="modal-hero">
        <img src="${movie.posterUrl}" alt="${escapeHtml(movie.title)}" />
        <div>
          <h2>${escapeHtml(movie.title)}</h2>
          <div class="modal-meta-row">
            <span class="meta-pill">⭐ ${movie.rating} / 10</span>
            <span class="meta-pill">⏱ ${escapeHtml(movie.runtime)}</span>
            <span class="meta-pill">📅 ${escapeHtml(movie.releaseDate)}</span>
          </div>
          <p class="status-text" style="margin-bottom:10px;">${escapeHtml(movie.genres.join(" • "))}</p>
          <p style="margin-bottom:16px; color:#e2e8f0;">${escapeHtml(movie.overview)}</p>
          <button id="modal-add-btn" class="btn-primary" ${saved ? "disabled" : ""}>
            ${saved ? "✓ In Watchlist" : "+ Add to Watchlist"}
          </button>
        </div>
      </div>
      <div class="modal-section">
        <h3>Top Cast</h3>
        <div class="cast-grid">${castHtml}</div>
      </div>
      <div class="modal-section">
        <h3>Reviews</h3>
        ${reviewsHtml}
      </div>
    `;

    const modalAddBtn = document.getElementById("modal-add-btn");
    modalAddBtn.addEventListener("click", async () => {
      await addToWatchlist(movie);
      modalAddBtn.textContent = "✓ In Watchlist";
      modalAddBtn.disabled = true;
    });
  } catch (err) {
    modalBody.innerHTML = `<p class="loading-text">Error: ${escapeHtml(err.message)}</p>`;
  }
}

function isInWatchlist(movieId) {
  return watchlist.some((item) => Number(item.id) === Number(movieId));
}

function renderMovies(movies) {
  if (!movies.length) {
    moviesGrid.innerHTML = `<p class="status-text">No movies found.</p>`;
    return;
  }
  moviesGrid.innerHTML = "";
  movies.forEach((movie) => {
    const saved = isInWatchlist(movie.id);
    const card = document.createElement("article");
    card.className = "movie-card";
    card.innerHTML = `
      <div class="poster-wrap">
        <img src="${movie.posterUrl}" alt="${escapeHtml(movie.title)}" />
        <span class="rating-badge">⭐ ${movie.rating}</span>
      </div>
      <div class="movie-info">
        <h3 class="movie-title">${escapeHtml(movie.title)}</h3>
        <div class="movie-meta">${movie.releaseDate ? movie.releaseDate.slice(0, 4) : "N/A"}</div>
        <div class="card-actions">
          <button class="btn-secondary details-btn">Details</button>
          <button class="btn-primary add-btn" ${saved ? "disabled" : ""}>
            ${saved ? "Saved" : "+ Watchlist"}
          </button>
        </div>
      </div>
    `;

    card.querySelector(".poster-wrap").addEventListener("click", () => openMovieModal(movie.id));
    card.querySelector(".movie-title").addEventListener("click", () => openMovieModal(movie.id));
    card.querySelector(".details-btn").addEventListener("click", () => openMovieModal(movie.id));
    card.querySelector(".add-btn").addEventListener("click", () => addToWatchlist(movie));

    moviesGrid.appendChild(card);
  });
}

async function fetchWatchlist() {
  try {
    const res = await fetch(`${API_BASE}/watchlist`);
    const data = await res.json();
    watchlist = data.watchlist || [];
    renderWatchlist();
  } catch (err) {
    console.error("Watchlist error:", err);
  }
}

function renderWatchlist() {
  watchlistCountEl.textContent = watchlist.length;
  navWatchlistCountEl.textContent = watchlist.length;
  if (!watchlist.length) {
    watchlistItemsEl.innerHTML = `<p class="status-text">Your watchlist is empty.</p>`;
    return;
  }
  watchlistItemsEl.innerHTML = "";
  watchlist.forEach((item) => {
    const nextStatus = item.status === "Watched" ? "Watch Later" : "Watched";
    const card = document.createElement("div");
    card.className = "watchlist-card";
    card.innerHTML = `
      <div class="watchlist-top">
        <img src="${item.posterUrl}" alt="${escapeHtml(item.title)}" />
        <div>
          <strong>${escapeHtml(item.title)}</strong>
          <div><span class="badge ${item.status === "Watched" ? "watched" : ""}">${item.status}</span></div>
        </div>
      </div>
      <div class="watchlist-actions">
        <button class="btn-secondary toggle-btn">${item.status === "Watched" ? "Watch Later" : "Mark Watched"}</button>
        <button class="btn-danger remove-btn">Remove</button>
      </div>
    `;
    card.querySelector(".toggle-btn").addEventListener("click", () => updateWatchlistStatus(item.id, nextStatus));
    card.querySelector(".remove-btn").addEventListener("click", () => removeFromWatchlist(item.id));
    watchlistItemsEl.appendChild(card);
  });
}

async function addToWatchlist(movie) {
  try {
    const res = await fetch(`${API_BASE}/watchlist`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(movie)
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Could not add movie");
    watchlist = data.watchlist;
    renderWatchlist();
    renderMovies(currentMovies);
  } catch (err) {
    alert(err.message);
  }
}

async function updateWatchlistStatus(id, status) {
  const res = await fetch(`${API_BASE}/watchlist/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ status })
  });
  const data = await res.json();
  if (res.ok) {
    watchlist = data.watchlist;
    renderWatchlist();
  }
}

async function removeFromWatchlist(id) {
  const res = await fetch(`${API_BASE}/watchlist/${id}`, { method: "DELETE" });
  const data = await res.json();
  if (res.ok) {
    watchlist = data.watchlist;
    renderWatchlist();
    renderMovies(currentMovies);
  }
}

searchForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const q = searchInput.value.trim();
  if (!q) return fetchTrendingMovies();
  searchMovies(q);
});

homeLogo.addEventListener("click", () => {
  searchInput.value = "";
  fetchTrendingMovies();
});

navHome.addEventListener("click", () => {
  searchInput.value = "";
  window.scrollTo({ top: 0, behavior: "smooth" });
  fetchTrendingMovies();
});

navWatchlist.addEventListener("click", () => {
  document.getElementById("watchlist-panel").scrollIntoView({ behavior: "smooth" });
});

heroDetailsBtn.addEventListener("click", () => {
  if (featuredMovie) openMovieModal(featuredMovie.id);
});

heroExploreBtn.addEventListener("click", () => {
  document.getElementById("genres-section").scrollIntoView({ behavior: "smooth" });
});

modalClose.addEventListener("click", () => movieModal.classList.add("hidden"));
movieModal.addEventListener("click", (e) => {
  if (e.target === movieModal) movieModal.classList.add("hidden");
});

fetchWatchlist().then(() => {
  fetchGenres();
  fetchTrendingMovies();
});