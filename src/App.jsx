                  <div className="trade-choice-grid">
                    <div className="trade-choice">
                      <label htmlFor="offered-card">
                        <span>1. TA CARTE</span>
                        <small>La carte que tu proposes</small>
                      </label>

                      <select
                        id="offered-card"
                        value={selectedOfferedId}
                        onChange={(event) =>
                          setSelectedOfferedId(event.target.value)
                        }
                      >
                        <option value="">Choisir une carte...</option>
                        {myCards.map((card) => (
                          <option
                            key={card.collection_id}
                            value={card.collection_id}
                          >
                            {card.name} — {card.rarity}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="trade-choice">
                      <label htmlFor="requested-card">
                        <span>2. SA CARTE</span>
                        <small>La carte que tu souhaites recevoir</small>
                      </label>

                      <select
                        id="requested-card"
                        value={selectedRequestedId}
                        onChange={(event) =>
                          setSelectedRequestedId(event.target.value)
                        }
                      >
                        <option value="">Choisir une carte...</option>
                        {selectedPlayerCards.map((card) => (
                          <option
                            key={card.collection_id}
                            value={card.collection_id}
                          >
                            {card.name} — {card.rarity}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {myCards.length === 0 && (
                    <p className="trade-empty-message">
                      Tu n'as aucune carte à proposer pour le moment.
                    </p>
                  )}

                  {selectedPlayerCards.length === 0 && (
                    <p className="trade-empty-message">
                      Ce joueur ne possède aucune carte à échanger.
                    </p>
                  )}

                  <div className="trade-preview">
                    <div>
                      <span>TON OFFRE</span>
                      {(() => {
                        const card = myCards.find(
                          (item) => item.collection_id === selectedOfferedId
                        );

                        return card ? (
                          <TradeCardPreview
                            image={card.image_url}
                            name={card.name}
                            rarity={card.rarity}
                          />
                        ) : (
                          <p>Aucune carte sélectionnée</p>
                        );
                      })()}
                    </div>

                    <div className="trade-preview-arrow">⇄</div>

                    <div>
                      <span>SA CARTE</span>
                      {(() => {
                        const card = selectedPlayerCards.find(
                          (item) => item.collection_id === selectedRequestedId
                        );

                        return card ? (
                          <TradeCardPreview
                            image={card.image_url}
                            name={card.name}
                            rarity={card.rarity}
                          />
                        ) : (
                          <p>Aucune carte sélectionnée</p>
                        );
                      })()}
                    </div>
                  </div>

                  <button
                    className="primary-button trade-send-button"
                    onClick={createTrade}
                    disabled={
                      tradeBusy ||
                      !selectedOfferedId ||
                      !selectedRequestedId ||
                      selectedPlayerCards.length === 0
                    }
                  >
                    {tradeBusy
                      ? "ENVOI EN COURS..."
                      : "ENVOYER LA PROPOSITION"}
                  </button>
                </div>
              )}
            </div>

            <div className="trade-lists">
              <div className="trade-list-panel">
                <div className="trade-list-heading">
                  <h3>DEMANDES REÇUES</h3>
                  <span>{incomingTrades.length}</span>
                </div>

                {tradeLoading ? (
                  <p className="subtle-text">Chargement...</p>
                ) : incomingTrades.length === 0 ? (
                  <p className="trade-empty-message">
                    Tu n'as aucune demande en attente.
                  </p>
                ) : (
                  <div className="trade-request-list">
                    {incomingTrades.map((trade) => (
                      <div className="trade-request" key={trade.id}>
                        <div className="trade-request-top">
                          <strong>{trade.sender_name}</strong>
                          <span className="trade-status pending">
                            EN ATTENTE
                          </span>
                        </div>

                        <div className="trade-request-cards">
                          <TradeCardPreview
                            image={trade.offered_image_url}
                            name={trade.offered_name}
                            rarity={trade.offered_rarity}
                          />
                          <span className="trade-request-arrow">⇄</span>
                          <TradeCardPreview
                            image={trade.requested_image_url}
                            name={trade.requested_name}
                            rarity={trade.requested_rarity}
                          />
