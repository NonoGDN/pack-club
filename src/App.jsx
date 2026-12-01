              )}
            </div>

            <form className="admin-form" onSubmit={addCard}>
              <label>
                Nom de la carte
                <input
                  type="text"
                  value={cardName}
                  onChange={(event) => setCardName(event.target.value)}
                  placeholder="Nom de la personne"
                  required
                />
              </label>

              <label>
                Rareté
                <select
                  value={cardRarity}
                  onChange={(event) => setCardRarity(event.target.value)}
                >
                  <option>Commun</option>
                  <option>Rare</option>
                  <option>Épique</option>
                  <option>Légendaire</option>
                  <option>Mythique</option>
                </select>
              </label>

              <label>
                Image de la carte
                <input
                  id="card-file"
                  type="file"
                  accept="image/*"
                  onChange={(event) =>
                    setCardImage(event.target.files?.[0] || null)
                  }
                  required
                />
              </label>

              <button
                className="primary-button auth-submit"
                type="submit"
                disabled={addingCard}
              >
                {addingCard ? "AJOUT EN COURS..." : "AJOUTER LA CARTE"}
              </button>
            </form>

            <div className="admin-catalogue">
              <h3>CATALOGUE ({cards.length} CARTES)</h3>

              <div className="admin-card-list">
                {cards.map((card) => (
                  <div className="admin-card-row" key={card.id}>
                    <img src={card.image_url} alt={card.name} />
                    <div>
                      <strong>{card.name}</strong>
                      <span>{card.rarity}</span>
                    </div>
                    <button
                      className="delete-button"
                      onClick={() => deleteCard(card)}
                    >
                      SUPPRIMER
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </section>
        )}
      </main>

      <footer className="footer">
        <a className="logo" href="#accueil">
          PACK<span>CLUB</span>
        </a>
        <p>COLLECTIONNE. DÉCOUVRE. RECOMMENCE.</p>
        <small>© 2026 PACK CLUB</small>
      </footer>

      {selectedCard && (
        <div
          className="card-modal-backdrop"
          onClick={() => setSelectedCard(null)}
          role="presentation"
        >
          <div
            className="card-modal"
            onClick={(event) => event.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label={`Carte ${selectedCard.name}`}
          >
            <button
              className="card-modal-close"
              onClick={() => setSelectedCard(null)}
              aria-label="Fermer"
            >
              ×
            </button>

            <div className="card-modal-glow"></div>

            <div className="card-modal-card">
              <Card card={selectedCard} interactive={false} />
            </div>

            <div className="card-modal-details">
              <span className="eyebrow">PACK CLUB COLLECTOR</span>
              <h2>{selectedCard.name}</h2>
              <span
                className={`modal-rarity rarity-text-${rarityClass(
                  selectedCard.rarity
                )}`}
              >
                {selectedCard.rarity}
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
