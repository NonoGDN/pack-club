
import React, { useEffect, useState } from "react";
import { supabase } from "./supabase";

function App() {
  const [cards, setCards] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    async function fetchCards() {
      const { data, error } = await supabase
        .from("cards")
        .select("*");

      if (error) {
        setError("Impossible de charger les cartes.");
        console.error(error);
      } else {
        setCards(data || []);
      }

      setLoading(false);
    }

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
              <span className="subtitle">DÉCOUVRE TON PROCHAIN PACK</span>
              <h2>LES PACKS</h2>
            </div>
            <span className="pack-count">COLLECTION PRIVÉE</span>
          </div>

          <div className="pack-box">
            <div className="pack-visual">🎴</div>
            <div className="pack-info">
              <span className="subtitle">PACK CLUB ORIGINAL</span>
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
          <span className="subtitle">TON ESPACE PERSONNEL</span>
          <h2>MA COLLECTION</h2>
          <p>Retrouve ici toutes les cartes disponibles.</p>

          {loading && <p>Chargement des cartes...</p>}

          {error && <p>{error}</p>}

          {!loading && !error && cards.length === 0 && (
            <div className="collection-empty">
              <span>🃏</span>
              <h3>AUCUNE CARTE POUR LE MOMENT</h3>
              <p>Les cartes apparaîtront ici.</p>
            </div>
          )}

          <div className="cards-grid">
            {cards.map((card) => (
              <div className="collection-card" key={card.id}>
                {card.image && (
                  <img
                    src={card.image}
                    alt={card.name}
                  />
                )}

                <span className="card-rarity">
                  {card.rarity}
                </span>

                <h3>{card.name}</h3>
              </div>
            ))}
          </div>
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
