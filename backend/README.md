# RK genres

A movie discovery and personal watchlist web application powered by a Node.js/Express backend, the TMDB API, and local JSON storage.

## Features

- **Browse Genres & Trending Movies:** Discover official movie genres, weekly trending titles, and genre-filtered movies.
- **Movie Search:** Search movies by title through the backend API.
- **Movie Details Modal:** View runtime, genres, overview, cast, and reviews with resilient handling when optional cast or review data is unavailable.
- **Persistent Watchlist:** Add movies to a watchlist, toggle watch status (`Watch Later` / `Watched`), and remove items using `backend/watchlist.json`.

## Project Structure

```text
movie-watchlist-app/
├── backend/
│   ├── server.js
│   ├── package.json
│   ├── watchlist.json
│   └── .env
└── frontend/
    ├── index.html
    ├── app.js
    └── style.css