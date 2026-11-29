
import React, { useEffect, useState } from "react";
import "./App.css";
import { supabase } from "./supabase";

const ADMIN_ID = "bae2a36d-22e2-47b8-9839-f0a84ae9a576";
const BUCKET = "card-images";

const CARD_WIDTH = 800;
const CARD_HEIGHT = 1000;

async function resizeImage(file) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    const url = URL.createObjectURL(file);

    image.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = CARD_WIDTH;
      canvas.height = CARD_HEIGHT;

      const ctx = canvas.getContext("2d");
      const ratio = CARD_WIDTH / CARD_HEIGHT;
      const imageRatio = image.width / image.height;

      let sw, sh, sx, sy;

      if (imageRatio > ratio) {
        sh = image.height;
        sw = image.height * ratio;
        sx = (image.width - sw) / 2;
        sy = 0;
      } else {
        sw = image.width;
        sh = image.width / ratio;
        sx = 0;
        sy = (image.height - sh) / 2;
      }

      ctx.drawImage(image, sx, sy, sw, sh, 0, 0, CARD_WIDTH, CARD_HEIGHT);

      canvas.toBlob((blob) => {
        URL.revokeObjectURL(url);
        if (!blob) {
          reject(new Error("Impossible de redimensionner l'image."));
          return;
        }
        resolve(blob);
      }, "image/jpeg", 0.88);
    };

    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Impossible de lire cette image."));
    };

    image.src = url;
  });
}

function App() {
  const [cards, setCards] = useState([]);
  const [myCards, setMyCards] = useState([]);
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [collectionLoading, setCollectionLoading] = useState(false);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [username, setUsername] = useState("");
  const [authMode, setAuthMode] = useState("login");

  const [name, setName] = useState("");
  const [rarity, setRarity] = useState("Rare");
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState("");

  const [saving, setSaving] = useState(false);
  const [opening, setOpening] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const [packCards, setPackCards] = useState([]);
  const [message, setMessage] = useState("");

  const isAdmin = user?.id === ADMIN_ID;
  const displayName = user?.user_metadata?.display_name || user?.email;

  // AUTHENTIFICATION
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setUser(data.session?.user ?? null);
    });

    const { data: listener } = supabase.auth.onAuthStateChange(
      (_event, session) => {
        setUser(session?.user ?? null);
      }
    );

    return () => listener.subscription.unsubscribe();
  }, []);

  // CARTES DISPONIBLES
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

  // COLLECTION PERSONNELLE
  async function fetchMyCollection() {
    if (!user) {
      setMyCards([]);
      return;
    }

    setCollectionLoading(true);

    const { data, error } = await supabase
      .from("user_cards")
      .select(`
        id,
        obtained_at,
        cards (
          id,
          name,
          rarity,
          image_url,
          storage_path
        )
      `)
      .eq("user_id", user.id)
      .order("obtained_at", { ascending: false });

    if (error) {
      setMessage(error.message);
    } else {
      setMyCards(
        (data || [])
          .filter((item) => item.cards)
          .map((item) => ({
            ...item.cards,
            obtained_at: item.obtained_at,
            collection_id: item.id,
          }))
      );
    }

    setCollectionLoading(false);
  }

  useEffect(() => {
    fetchMyCollection();
  }, [user]);

  // APERÇU IMAGE
  useEffect(() => {
    if (!file) {
      setPreview("");
      return;
    }

    const url = URL.createObjectURL(file);
    setPreview(url);

    return () => URL.revokeObjectURL(url);
  }, [file]);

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

  // INSCRIPTION
  async function signup(e) {
    e.preventDefault();
    setMessage("");

    if (username.trim().length < 3) {
      setMessage("Ton pseudo doit contenir au moins 3 caractères.");
      return;
    }

    if (password.length < 6) {
      setMessage("Ton mot de passe doit contenir au moins 6 caractères.");
      return;
    }

    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: {
          display_name: username.trim(),
        },
      },
    });

    if (error) {
      setMessage(error.message);
      return;
    }

    setPassword("");

    if (data.session) {
      setMessage("Bienvenue sur PACK CLUB !");
    } else {
      setMessage("Compte créé ! Vérifie tes e-mails pour confirmer ton inscription.");
    }
  }

  // DECONNEXION
  async function logout() {
    const { error } = await supabase.auth.signOut();

    if (error) {
      setMessage(error.message);
      return;
    }

    setMyCards([]);
    setPackCards([]);
    setRevealed(false);
    setMessage("Déconnexion effectuée.");
  }

  // AJOUTER UNE CARTE (ADMIN)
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

    let path = null;

    try {
      const resizedImage = await resizeImage(file);
      path = `${user.id}/${crypto.randomUUID()}.jpg`;

      const { error: uploadError } = await supabase.storage
        .from(BUCKET)
        .upload(path, resizedImage, {
          contentType: "image/jpeg",
          cacheControl: "3600",
        });

      if (uploadError) throw uploadError;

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

      if (insertError) throw insertError;

      setMessage("Carte ajoutée avec succès !");
      setName("");
      setRarity("Rare");
      setFile(null);

      const input = document.getElementById("card-image");
      if (input) input.value = "";

      await fetchCards();
    } catch (error) {
      if (path) {
        await supabase.storage.from(BUCKET).remove([path]);
      }
      setMessage(error.message || "Une erreur est survenue.");
    }

    setSaving(false);
  }

  // SUPPRIMER UNE CARTE (ADMIN)
  async function deleteCard(card) {
    if (!isAdmin) return;

    if (!window.confirm(`Supprimer la carte ${card.name} ?`)) return;

    const { error } = await supabase
      .from("cards")
      .delete()
      .eq("id", card.id);

    if (error) {
      setMessage(error.message);
      return;
    }

    if (card.storage_path) {
      await supabase.storage.from(BUCKET).remove([card.storage_path]);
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

    // Mise à jour de la collection du joueur
    await fetchMyCollection();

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

  function getRarityClass(value = "Rare") {
    return value
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase();
  }

  function renderCard(card, index = 0, reveal = false) {
    return (
      <article
        className={`collection-card rarity-${getRarityClass(card.rarity)} ${
          reveal ? "pack-reveal" : ""
        }`}
        key={card.collection_id || `${card.id}-${index}`}
        style={reveal ? { animationDelay: `${index * 0.8}s` } : {}}
      >
        <div className="card-image">
          {card.image_url ? (
            <img src={card.image_url} alt={card.name} />
          ) : (
            <div className="card-placeholder">🃏</div>
          )}

          <div className="card-shine"></div>

          <div className="card-top">
            <span className="card-rarity">{card.rarity}</span>
            <span className="card-star">✦</span>
          </div>

          <div className="card-bottom">
            <span className="card-edition">PACK CLUB ORIGINAL</span>
            <h3>{card.name}</h3>
            <div className="card-bottom-line"></div>
          </div>
        </div>
      </article>
    );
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
          <a href="#collection">Ma collection</a>
          <a href="#admin">Mon compte</a>
        </nav>

        {user ? (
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
            <span className="subtitle">LE JEU DE COLLECTION ENTRE POTES</span>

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
            <div className="hero-card-inner">
              <span className="card-rarity">LÉGENDAIRE</span>
              <div className="hero-question">?</div>
              <h2>TA PROCHAINE CARTE</h2>
              <p>PACK CLUB · COLLECTION</p>
            </div>
          </div>
        </section>

        {/* PACKS */}
        <section className="packs-section" id="packs">
          <div className="section-heading">
            <div>
              <span className="subtitle">DÉCOUVRE TON PROCHAIN PACK</span>
              <h2>LES PACKS</h2>
            </div>
            <span className="pack-count">COLLECTION PRIVÉE</span>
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
              <span className="subtitle">PACK CLUB ORIGINAL</span>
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

              {!user && <p>Connecte-toi pour ouvrir un pack.</p>}

              {cards.length < 3 && (
                <p>Il faut au moins 3 cartes disponibles.</p>
              )}
            </div>
          </div>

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
                <span className="subtitle">PACK CLUB ORIGINAL</span>
                <h2>PACK OUVERT !</h2>
                <p>TES 3 NOUVELLES CARTES</p>

                <div className="cards-grid pack-reveal-grid">
                  {packCards.map((card, index) =>
                    renderCard(card, index, true)
                  )}
                </div>

                <button className="main-button" onClick={closePack}>
                  CONTINUER
                </button>
              </div>
            </div>
          )}
        </section>

        {/* COLLECTION PERSONNELLE */}
        <section className="collection-section" id="collection">
          <span className="subtitle">TA COLLECTION PERSONNELLE</span>
          <h2>
            {user ? `COLLECTION DE ${displayName}` : "MA COLLECTION"}
          </h2>

          {!user && (
            <p>Connecte-toi pour découvrir tes cartes personnelles.</p>
          )}

          {user && collectionLoading && <p>Chargement de ta collection...</p>}

          {user && !collectionLoading && (
            <>
              <p className="pack-count">
                {myCards.length} CARTE{myCards.length > 1 ? "S" : "" COLLECTÉE{myCards.length > 1 ? "S" : ""}
              </p>

              {myCards.length > 0 ? (
                <div className="cards-grid">
                  {myCards.map((card, index) => renderCard(card, index))}
                </div>
              ) : (
                <p>Ta collection est vide. Ouvre ton premier pack !</p>
              )}
            </>
          )}
        </section>

        {/* COMPTE ET ADMINISTRATION */}
        <section className="collection-section" id="admin">
          <span className="subtitle">ESPACE PERSONNEL</span>
          <h2>{isAdmin ? "ADMINISTRATION" : "MON COMPTE"}</h2>

          {!user ? (
            <div className="admin-panel">
              <h3>
                {authMode === "login"
                  ? "CONNEXION À PACK CLUB"
                  : "CRÉER MON COMPTE"}
              </h3>

              <div className="auth-tabs">
                <button
                  type="button"
                  className={authMode === "login" ? "auth-tab active" : "auth-tab"}
                  onClick={() => {
                    setAuthMode("login");
                    setMessage("");
                  }}
                >
                  SE CONNECTER
                </button>

                <button
                  type="button"
                  className={authMode === "signup" ? "auth-tab active" : "auth-tab"}
                  onClick={() => {
                    setAuthMode("signup");
                    setMessage("");
                  }}
                >
                  S'INSCRIRE
                </button>
              </div>

              <form onSubmit={authMode === "login" ? login : signup}>
                {authMode === "signup" && (
                  <>
                    <label>Ton pseudo</label>
                    <input
                      type="text"
                      placeholder="Ex : Nolann"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      minLength={3}
                      maxLength={24}
                      required
                    />
                  </>
                )}

                <label>Adresse e-mail</label>
                <input
                  type="email"
                  placeholder="Adresse e-mail"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />

                <label>Mot de passe</label>
                <input
                  type="password"
                  placeholder="6 caractères minimum"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  minLength={6}
                  required
                />

                <button className="main-button" type="submit">
                  {authMode === "login"
                    ? "SE CONNECTER"
                    : "CRÉER MON COMPTE"}
                </button>
              </form>
            </div>
          ) : isAdmin ? (
            <div className="admin-panel">
              <h3>BIENVENUE ADMIN 👑</h3>
              <p>Connecté avec {user.email}</p>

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

                <label>Image de la carte (format automatique 4:5)</label>
                <input
                  id="card-image"
                  type="file"
                  accept="image/*"
                  onChange={(e) => setFile(e.target.files?.[0] || null)}
                  required
                />

                {preview && (
                  <div className="image-preview-container">
                    <p>APERÇU DE TA CARTE</p>
                    <div className={`collection-card rarity-${getRarityClass(rarity)}`}>
                      <div className="card-image">
                        <img src={preview} alt="Aperçu de la carte" />
                        <div className="card-shine"></div>
                        <div className="card-top">
                          <span className="card-rarity">{rarity}</span>
                          <span className="card-star">✦</span>
                        </div>
                        <div className="card-bottom">
                          <span className="card-edition">PACK CLUB ORIGINAL</span>
                          <h3>{name || "NOM DE LA CARTE"}</h3>
                          <div className="card-bottom-line"></div>
                        </div>
                      </div>
                    </div>
                    <span className="preview-format">800 × 1000 PX · 4:5</span>
                  </div>
                )}

                <button className="main-button" type="submit" disabled={saving}>
                  {saving ? "REDIMENSIONNEMENT..." : "AJOUTER LA CARTE +"}
                </button>
              </form>

              <h3>GÉRER LES CARTES ({cards.length})</h3>

              {cards.map((card) => (
                <div className="admin-card" key={card.id}>
                  <span>{card.name} — {card.rarity}</span>
                  <button type="button" onClick={() => deleteCard(card)}>
                    SUPPRIMER
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <div className="admin-panel">
              <h3>BIENVENUE {displayName} ! 👋</h3>
              <p>Ton compte PACK CLUB est connecté.</p>
              <p>{user.email}</p>
              <p>Tes cartes sont sauvegardées dans ta collection personnelle.</p>
            </div>
          )}

          {message && <p className="status-message">{message}</p>}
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
