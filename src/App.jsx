
import React from "react";

function App() {
  return (
    <div className="app">
      <header className="header">
        <div className="logo">
          PACK<span>CLUB</span>
        </div>

        <nav>
          <a href="#accueil">Accueil</a>
          <a href="#packs">Packs</a>
          <a href="#collection">Collection</a>
        </nav>

        <button className="login-button">
          Connexion
        </button>
      </header>

      <main>
        <section className="hero" id="accueil">
          <div className="hero-content">
            <span className="subtitle">
              ⚽ THE FOOTBALL CARD EXPERIENCE
            </span>

            <h1>
              COLLECTIONNE.
              <br />
              <span>OUVRE. DOMINE.</span>
            </h1>

            <p>
              Découvre les plus grandes stars du football.
              Ouvre tes packs et construis ta collection.
            </p>

            <a href="#packs" className="main-button">
              DÉCOUVRIR LES PACKS →
            </a>
          </div>

          <div className="hero-card">
            <div className="card-glow"></div>
            <div className="card-content">
              <span className="card-rarity">ICONIQUE</span>
              <div className="card-player">⚽</div>
              <h2>YOUR NEXT LEGEND</h2>
              <p>PACK CLUB · SPECIAL EDITION</p>
            </div>
          </div>
        </section>

        <section className="packs-section" id="packs">
          <div className="section-heading">
            <div>
              <span className="subtitle">À TOI DE JOUER</span>
              <h2>LES PACKS</h2>
            </div>
            <span className="pack-count">
              01 PACK DISPONIBLE
            </span>
          </div>

          <div className="pack-box">
            <div className="pack-visual">🏆</div>

            <div className="pack-info">
              <span className="subtitle">
                PACK DE DÉCOUVERTE
              </span>

              <h3>STARTER PACK</h3>

              <p>
                5 cartes de football à découvrir.
                Peut-être une légende t'attend-elle ?
              </p>

              <button className="main-button" disabled>
                BIENTÔT DISPONIBLE
              </button>
            </div>
          </div>
        </section>

        <section className="collection-section" id="collection">
          <span className="subtitle">
            TON ESPACE PERSONNEL
          </span>

          <h2>MA COLLECTION</h2>

          <p>
            Tes futures cartes seront réunies ici.
          </p>

          <div className="collection-empty">
            <span>🃏</span>
            <h3>TA COLLECTION T'ATTEND</h3>
            <p>Ouvre ton premier pack pour commencer.</p>
          </div>
        </section>
      </main>

      <footer>
        <div className="logo">
          PACK<span>CLUB</span>
        </div>

        <p>
          © 2026 PACK CLUB — FOOTBALL CARD EXPERIENCE
        </p>
      </footer>
    </div>
  );
}

export default App;
