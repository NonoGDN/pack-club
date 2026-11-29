
import React, { useEffect, useState } from "react";
import { supabase } from "./supabase";

function App() {
  const [cards, setCards] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function fetchCards() {
    setLoading(true);
    setError("");

    const { data, error } = await supabase
      .from("cards")
      .select("id, name, rarity, image_url, storage_path, created_at")
      .order("created_at", { ascending: false });

    if (error) {
      console.error("Erreur Supabase :", error);
      setError(error.message);
    } else {
      setCards(data || []);
    }

    setLoading(false);
  }

  useEffect(() => {
    fetchCards();
  }, []);

  return (
    <div className="app">
      <header className="header">
        <a href="#accueil" className="logo">
          PACK<span>CLUB</span>
        </a>

        <nav>
          <a href="#accueil">Accueil</a>
          <a href="#packs">Les packs</a>
          <a href="#collection">Ma collection</a>
        </nav>

        <button className="login-button" disabled>
          Connexion
        </button>
      </header>

      <main>
        <section className="hero" id="accueil">
          <div className="hero-content">
            <span className="subtitle">
              LE JEU DE COLLECTION ENTRE POTES
            </span>

            <h1>
              TES POTES.
              <br />
              <span>TES CARTES.</span>
              <br />
              TON PACK.
            </h1>

            <p>
              Collectionne les personnes de ton groupe,
              découvre les différentes raretés et
              complète ta collection.
            </p>

            <a href="#packs" className="main-button">
              DÉCOUVRIR LES PACKS →
            </a>
          </div>

          <div className="hero-card">
            <div className="card-glow"></div>
            <div className="card-content">
              <span className="card-rarity">LÉGENDAIRE</span>
              <div className="card-player">?</div>
              <h2>TA PROCHAINE CARTE</h2>
              <p>PACK CLUB · COLLECTION</p>
            </div>
          </div>
        </section>

        <section className="packs-section" id="packs">
          <div className="section-heading">
            <div>
              <span className="subtitle">
                DÉCOUVRE TON PROCHAIN PACK
              </span>
              <h2>LES PACKS</h2>
            </div>

            <span className="pack-count">
              COLLECTION PRIVÉE
            </span>
          </div>

          <div className="pack-box">
            <div className="pack-visual">🎴</div>

            <div className="pack-info">
              <span className="subtitle">
                PACK CLUB ORIGINAL
              </span>

              <h3>LE PACK CLASSIQUE</h3>

              <p>
                Découvre les cartes de ton groupe.
                Chaque carte possède son nom,
                son image et sa rareté.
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
            Retrouve ici toutes les cartes disponibles.
          </p>

          <button
            className="main-button"
            onClick={fetchCards}
            disabled={loading}
          >
            {loading ? "CHARGEMENT..." : "ACTUALISER LES CARTES ↻"}
          </button>

          {loading && (
            <p>Chargement des cartes...</p>
          )}

          {error && (
            <div className="collection-empty">
              <h3>ERREUR DE CHARGEMENT</h3>
              <p>{error}</p>
            </div>
          )}

          {!loading && !error && cards.length === 0 && (
            <div className="collection-empty">
              <span>🃏</span>
              <h3>TA COLLECTION EST VIDE</h3>
              <p>
                Tes premières cartes apparaîtront ici.
              </p>
            </div>
          )}

          {!loading && !error && cards.length > 0 && (
            <>
              <div className="section-heading">
                <h3>TES CARTES</h3>
                <span className="pack-count">
                  {cards.length} CARTE(S)
                </span>
              </div>

              <div className="cards-grid">
                {cards.map((card) => (
                  <div
                    className="collection-card"
                    key={card.id}
                  >
                    {card.image_url ? (
                      <img
                        src={card.image_url}
                        alt={card.name}
                      />
                    ) : (
                      <div className="card-player">
                        🃏
                      </div>
                    )}

                    <span className="card-rarity">
                      {card.rarity || "Sans rareté"}
                    </span>

                    <h3>{card.name}</h3>
                  </div>
                ))}
              </div>
            </>
          )}
        </section>
      </main>

      <footer>
        <div className="logo">
          PACK<span>CLUB</span>
        </div>

        <p>© 2026 PACK CLUB · COLLECT YOUR CREW</p>
      </footer>
    </div>
  );
}

export default App;
