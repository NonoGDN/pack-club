import "./App.css";
import React, { useEffect, useState } from "react";
import { supabase } from "./supabase";
import "./App.css";

const ADMIN_ID = "bae2a36d-22e2-47b8-9839-f0a84ae9a576";
const BUCKET = "card-images";

function App() {
  const [cards, setCards] = useState([]);
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const [name, setName] = useState("");
  const [rarity, setRarity] = useState("Rare");
  const [file, setFile] = useState(null);

  const [saving, setSaving] = useState(false);
  const [opening, setOpening] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const [packCards, setPackCards] = useState([]);
  const [message, setMessage] = useState("");

  const isAdmin = user?.id === ADMIN_ID;

  // AUTHENTIFICATION
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setUser(data.session?.user ?? null);
    });

    const { data: listener } =
      supabase.auth.onAuthStateChange((_event, session) => {
        setUser(session?.user ?? null);
      });

    return () => listener.subscription.unsubscribe();
  }, []);

  // CHARGEMENT DES CARTES
  async function fetchCards() {
    setLoading(true);

    const { data, error } = await supabase
      .from("cards")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) {
      setMessage(error.message);
    } else {
      setCards(data || []);
    }

    setLoading(false);
  }

  useEffect(() => {
    fetchCards();
  }, []);

  // CONNEXION
  async function login(e) {
    e.preventDefault();
    setMessage("");

    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error) {
      setMessage(error.message);
    } else {
      setMessage("Connexion réussie !");
      setPassword("");
    }
  }

  // DECONNEXION
  async function logout() {
    const { error } = await supabase.auth.signOut();

    if (error) {
      setMessage(error.message);
      return;
    }

    setPackCards([]);
    setRevealed(false);
    setMessage("Déconnexion effectuée.");
  }

  // AJOUTER UNE CARTE
  async function addCard(e) {
    e.preventDefault();

    if (!isAdmin) {
      setMessage("Accès administrateur refusé.");
      return;
    }

    if (!name.trim() || !file) {
      setMessage("Ajoute un nom et une image.");
      return;
    }

    if (!file.type.startsWith("image/")) {
      setMessage("Choisis un fichier image.");
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setMessage("Image trop volumineuse (5 Mo maximum).");
      return;
    }

    setSaving(true);
    setMessage("");

    const extension = file.name.split(".").pop().toLowerCase();
    const path = `${user.id}/${crypto.randomUUID()}.${extension}`;

    const { error: uploadError } = await supabase.storage
      .from(BUCKET)
      .upload(path, file);

    if (uploadError) {
      setMessage(uploadError.message);
      setSaving(false);
      return;
    }

    const { data: imageData } = supabase.storage
      .from(BUCKET)
      .getPublicUrl(path);

    const { error: insertError } = await supabase
      .from("cards")
      .insert({
        name: name.trim(),
        rarity,
        image_url: imageData.publicUrl,
        storage_path: path,
      });

    if (insertError) {
      await supabase.storage.from(BUCKET).remove([path]);
      setMessage(insertError.message);
    } else {
      setMessage("Carte ajoutée avec succès !");

      setName("");
      setRarity("Rare");
      setFile(null);

      const input = document.getElementById("card-image");
      if (input) input.value = "";

      await fetchCards();
    }

    setSaving(false);
  }

  // SUPPRIMER UNE CARTE
  async function deleteCard(card) {
    if (!isAdmin) return;

    if (!window.confirm(`Supprimer la carte ${card.name} ?`)) {
      return;
    }

    const { error } = await supabase
      .from("cards")
      .delete()
      .eq("id", card.id);

    if (error) {
      setMessage(error.message);
      return;
    }

    if (card.storage_path) {
      await supabase.storage
        .from(BUCKET)
        .remove([card.storage_path]);
    }

    setMessage("Carte supprimée !");
    await fetchCards();
  }

  // OUVERTURE DU PACK
  async function openPack() {
    if (!user) {
      setMessage("Connecte-toi pour ouvrir un pack !");
      return;
    }

    if (opening || packCards.length > 0) return;

    if (cards.length < 3) {
      setMessage("Il faut au moins 3 cartes disponibles !");
      return;
    }

    setOpening(true);
    setRevealed(false);
    setPackCards([]);
    setMessage("");

    const { data, error } = await supabase.rpc("open_pack");

    if (error) {
      setMessage(error.message);
      setOpening(false);
      return;
    }

    if (!data || data.length !== 3) {
      setMessage("Le pack n'a pas pu générer 3 cartes.");
      setOpening(false);
      return;
    }

    setPackCards(data);

    // Animation du booster
    setTimeout(() => {
      setOpening(false);
      setRevealed(true);
      setMessage("PACK OUVERT AVEC SUCCÈS !");
    }, 1800);
  }

  function closePack() {
    setPackCards([]);
    setRevealed(false);
  }

  function getRarityClass(value) {
    return value
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase();
  }

  return (
    <div className="app">

      {/* HEADER */}
      <header className="header">
        <a href="#accueil" className="logo">
          PACK<span>CLUB</span>
        </a>

        <nav>
          <a href="#accueil">Accueil</a>
          <a href="#packs">Les packs</a>
          <a href="#collection">Collection</a>
          <a href="#admin">ADMIN</a>
        </nav>

        {isAdmin ? (
          <button className="login-button" onClick={logout}>
            Déconnexion
          </button>
        ) : (
          <a href="#admin" className="login-button">
            Connexion
          </a>
        )}
      </header>

      <main>

        {/* ACCUEIL */}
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

        {/* PACKS */}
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

            <div className={`pack-visual ${opening ? "pack-shaking" : ""}`}>
              <div className="pack-light"></div>
              <div className="pack-cover">
                <span>PACK</span>
                <strong>CLUB</strong>
                <small>ORIGINAL · 3 CARTES</small>
                <div className="pack-symbol">✦</div>
              </div>
            </div>

            <div className="pack-info">
              <span className="subtitle">
                PACK CLUB ORIGINAL
              </span>

              <h3>LE PACK CLASSIQUE</h3>

              <p>
                Découvre les cartes de ton groupe.
                Trois cartes aléatoires dans chaque pack.
              </p>

              <button
                className="main-button"
                onClick={openPack}
                disabled={opening || packCards.length > 0 || cards.length < 3}
              >
                {opening
                  ? "OUVERTURE DU PACK..."
                  : packCards.length > 0
                  ? "PACK OUVERT"
                  : "OUVRIR UN PACK 🎴"}
              </button>

              {!user && (
                <p>Connecte-toi pour ouvrir un pack.</p>
              )}

              {cards.length < 3 && (
                <p>Il faut au moins 3 cartes disponibles.</p>
              )}
            </div>
          </div>

          {/* ANIMATION ET RESULTATS */}
          {opening && (
            <div className="opening-message">
              <div className="opening-spinner"></div>
              <h2>PRÉPARE-TOI...</h2>
              <p>TON PACK EST EN TRAIN DE S'OUVRIR</p>
            </div>
          )}

          {revealed && packCards.length === 3 && (
            <div className="pack-overlay">

              <div className="pack-results">
                <span className="subtitle">
                  PACK CLUB ORIGINAL
                </span>

                <h2>PACK OUVERT !</h2>

                <p>TES 3 NOUVELLES CARTES</p>

                <div className="cards-grid pack-reveal-grid">
                  {packCards.map((card, index) => (
                    <div
                      className={`collection-card pack-reveal rarity-${getRarityClass(card.rarity)}`}
                      key={`${card.id}-${index}`}
                      style={{ animationDelay: `${index * 0.8}s` }}
                    >
                      {card.image_url ? (
                        <img src={card.image_url} alt={card.name} />
                      ) : (
                        <div className="card-player">🃏</div>
                      )}

                      <span className="card-rarity">
                        {card.rarity}
                      </span>

                      <h3>{card.name}</h3>
                    </div>
                  ))}
                </div>

                <button className="main-button" onClick={closePack}>
                  CONTINUER
                </button>
              </div>
            </div>
          )}

        </section>

        {/* COLLECTION */}
        <section className="collection-section" id="collection">

          <span className="subtitle">COLLECTION</span>
          <h2>LES CARTES DU CLUB</h2>

          {loading && <p>Chargement...</p>}

          {!loading && (
            <div className="cards-grid">
              {cards.map((card) => (
                <div className="collection-card" key={card.id}>

                  {card.image_url ? (
                    <img src={card.image_url} alt={card.name} />
                  ) : (
                    <div className="card-player">🃏</div>
                  )}

                  <span className="card-rarity">
                    {card.rarity}
                  </span>

                  <h3>{card.name}</h3>
                </div>
              ))}
            </div>
          )}

          {!loading && cards.length === 0 && (
            <p>Aucune carte disponible.</p>
          )}
        </section>

        {/* ADMIN */}
        <section className="collection-section" id="admin">

          <span className="subtitle">ESPACE PRIVÉ</span>
          <h2>ADMINISTRATION</h2>

          {!isAdmin ? (

            <form onSubmit={login} className="admin-panel">
              <h3>CONNEXION ADMIN</h3>

              <input
                type="email"
                placeholder="Adresse e-mail"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />

              <input
                type="password"
                placeholder="Mot de passe"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />

              <button className="main-button" type="submit">
                SE CONNECTER
              </button>
            </form>

          ) : (

            <div className="admin-panel">
              <h3>BIENVENUE ADMIN 👑</h3>

              <form onSubmit={addCard}>

                <label>Nom de la carte</label>

                <input
                  type="text"
                  placeholder="Ex : Nolann"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />

                <label>Rareté</label>

                <select
                  value={rarity}
                  onChange={(e) => setRarity(e.target.value)}
                >
                  <option value="Commun">Commun</option>
                  <option value="Rare">Rare</option>
                  <option value="Épique">Épique</option>
                  <option value="Légendaire">Légendaire</option>
                  <option value="Mythique">Mythique</option>
                </select>

                <label>Image de la carte</label>

                <input
                  id="card-image"
                  type="file"
                  accept="image/*"
                  onChange={(e) => setFile(e.target.files?.[0] || null)}
                  required
                />

                {file && <p>Image choisie : {file.name}</p>}

                <button
                  className="main-button"
                  type="submit"
                  disabled={saving}
                >
                  {saving
                    ? "ENREGISTREMENT..."
                    : "AJOUTER LA CARTE +"}
                </button>

              </form>

              <h3>GÉRER LES CARTES ({cards.length})</h3>

              {cards.map((card) => (
                <div className="admin-card" key={card.id}>
                  <span>
                    {card.name} — {card.rarity}
                  </span>

                  <button
                    type="button"
                    onClick={() => deleteCard(card)}
                  >
                    SUPPRIMER
                  </button>
                </div>
              ))}
            </div>
          )}

          {message && <p className="status-message">{message}</p>}

        </section>
      </main>

      {/* FOOTER */}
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
