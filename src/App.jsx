
import React, { useEffect, useState } from "react";
import { supabase } from "./supabase";
import "./App.css";

const ADMIN_ID = "bae2a36d-22e2-47b8-9839-f0a84ae9a576";
const BUCKET = "card-images";

function rarityClass(rarity = "") {
  return rarity.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

function formatTime(seconds) {
  const s = Math.max(0, Number(seconds) || 0);
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, "0")}`;
}

async function resizeImage(file) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);

    img.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = 800;
      canvas.height = 1000;

      const ctx = canvas.getContext("2d");
      const scale = Math.max(800 / img.width, 1000 / img.height);
      const width = img.width * scale;
      const height = img.height * scale;

      ctx.drawImage(
        img,
        (800 - width) / 2,
        (1000 - height) / 2,
        width,
        height
      );

      canvas.toBlob(
        (blob) => {
          URL.revokeObjectURL(url);
          if (!blob) return reject(new Error("Impossible de convertir l'image"));
          resolve(blob);
        },
        "image/jpeg",
        0.90
      );
    };

    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Image illisible"));
    };

    img.src = url;
  });
}

function Card({ card, small = false, count = 1 }) {
  if (!card) return null;

  const rarity = rarityClass(card.rarity);

  return (
    <article
      className={`player-card rarity-${rarity} ${small ? "small-card" : ""}`}
    >
      <div className="card-rarity">{card.rarity}</div>

      <div className="card-image-wrap">
        {card.image_url ? (
          <img
            className="card-image"
            src={card.image_url}
            alt={card.name}
          />
        ) : (
          <div className="no-image">PACK CLUB</div>
        )}
      </div>

      <div className="card-name">{card.name}</div>

      {count > 1 && (
        <div className="duplicate-badge">x{count}</div>
      )}
    </article>
  );
}

export default function App() {
  const [user, setUser] = useState(null);
  const [cards, setCards] = useState([]);
  const [myCards, setMyCards] = useState([]);

  const [loading, setLoading] = useState(true);
  const [collectionLoading, setCollectionLoading] = useState(false);

  const [authMode, setAuthMode] = useState("login");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const [message, setMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");

  const [cardName, setCardName] = useState("");
  const [cardRarity, setCardRarity] = useState("Commun");
  const [cardImage, setCardImage] = useState(null);
  const [addingCard, setAddingCard] = useState(false);

  const [packCards, setPackCards] = useState([]);
  const [isOpening, setIsOpening] = useState(false);
  const [showReveal, setShowReveal] = useState(false);

  const [packCount, setPackCount] = useState(0);
  const [secondsUntilNext, setSecondsUntilNext] = useState(0);

  const isAdmin = user?.id === ADMIN_ID;

  const groupedCards = myCards.reduce((acc, item) => {
    const card = item.card;
    if (!card) return acc;

    const existing = acc.find((entry) => entry.id === card.id);

    if (existing) {
      existing.count += 1;
    } else {
      acc.push({ ...card, count: 1 });
    }

    return acc;
  }, []);

  const uniqueCards = groupedCards.length;
  const totalCards = myCards.length;

  async function fetchCards() {
    const { data, error } = await supabase
      .from("cards")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) {
      console.error(error);
      return;
    }

    setCards(data || []);
  }

  async function fetchMyCollection() {
    if (!user) return;

    setCollectionLoading(true);

    const { data, error } = await supabase
      .from("user_cards")
      .select(`
        id,
        user_id,
        card_id,
        obtained_at,
        cards (
          id,
          name,
          rarity,
          image_url,
          storage_path,
          created_at
        )
      `)
      .eq("user_id", user.id)
      .order("obtained_at", { ascending: false });

    if (error) {
      console.error(error);
      setCollectionLoading(false);
      return;
    }

    const collection = (data || [])
      .filter((item) => item.cards)
      .map((item) => ({
        ...item,
        card: item.cards,
      }));

    setMyCards(collection);
    setCollectionLoading(false);
  }

  async function fetchPackStatus() {
    if (!user) return;

    const { data, error } = await supabase.rpc("get_pack_status");

    if (error) {
      console.error("Erreur stock packs :", error);
      return;
    }

    const status = Array.isArray(data) ? data[0] : data;

    if (!status) return;

    setPackCount(Number(status.packs ?? 0));
    setSecondsUntilNext(Number(status.seconds_until_next ?? 0));
  }

  // Session et connexion
  useEffect(() => {
    let mounted = true;

    async function init() {
      const { data } = await supabase.auth.getSession();

      if (mounted) {
        setUser(data.session?.user ?? null);
        setLoading(false);
      }
    }

    init();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
      setMessage("");
      setErrorMessage("");
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  // Cartes disponibles
  useEffect(() => {
    fetchCards();
  }, []);

  // Collection et stock
  useEffect(() => {
    if (!user) {
      setMyCards([]);
      setPackCount(0);
      setSecondsUntilNext(0);
      return;
    }

    fetchMyCollection();
    fetchPackStatus();

    const refresh = setInterval(() => {
      fetchPackStatus();
    }, 15000);

    return () => clearInterval(refresh);
  }, [user]);

  // Chronomètre local
  useEffect(() => {
    if (!user || packCount >= 10) {
      setSecondsUntilNext((prev) => (packCount >= 10 ? 0 : prev));
      return;
    }

    const timer = setInterval(() => {
      setSecondsUntilNext((prev) => {
        if (prev <= 1) {
          fetchPackStatus();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [user, packCount]);

  async function handleAuth(e) {
    e.preventDefault();
    setMessage("");
    setErrorMessage("");

    if (authMode === "signup") {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: {
            display_name: username,
          },
        },
      });

      if (error) {
        setErrorMessage(error.message);
        return;
      }

      if (data.session) {
        setMessage("Compte créé avec succès !");
      } else {
        setMessage("Compte créé. Vérifie ton email si nécessaire.");
      }
    } else {
      const { error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (error) {
        setErrorMessage(error.message);
      } else {
        setMessage("Connexion réussie !");
      }
    }
  }

  async function logout() {
    await supabase.auth.signOut();
    setUser(null);
    setMyCards([]);
    setPackCards([]);
    setShowReveal(false);
  }

  async function openPack() {
    if (!user || packCount <= 0 || isOpening) return;

    setIsOpening(true);
    setShowReveal(false);
    setMessage("");
    setErrorMessage("");

    try {
      // Mise à jour du stock côté serveur
      const { data: statusData, error: statusError } =
        await supabase.rpc("get_pack_status");

      if (statusError) throw statusError;

      const status = Array.isArray(statusData)
        ? statusData[0]
        : statusData;

      if (!status || Number(status.packs) <= 0) {
        setPackCount(0);
        setSecondsUntilNext(Number(status?.seconds_until_next ?? 0));
        throw new Error("NO_PACKS: Aucun pack disponible.");
      }

      // Ouverture atomique et sécurisée côté serveur
      const { data, error } = await supabase.rpc("open_pack");

      if (error) throw error;

      if (!data || data.length === 0) {
        throw new Error("Aucune carte n'a été obtenue.");
      }

      setPackCards(data);

      await fetchPackStatus();
      await fetchMyCollection();

      // Animation
      await new Promise((resolve) => setTimeout(resolve, 1600));

      setIsOpening(false);
      setShowReveal(true);
    } catch (error) {
      console.error(error);
      setErrorMessage(error.message || "Impossible d'ouvrir le pack.");

      await fetchPackStatus();
      await fetchMyCollection();

      setIsOpening(false);
    }
  }

  async function addCard(e) {
    e.preventDefault();

    if (!isAdmin) return;
    if (!cardName.trim()) {
      setErrorMessage("Le nom de la carte est obligatoire.");
      return;
    }

    if (!cardImage) {
      setErrorMessage("Choisis une image.");
      return;
    }

    setAddingCard(true);
    setErrorMessage("");
    setMessage("");

    try {
      const resized = await resizeImage(cardImage);
      const fileName = `${Date.now()}-${Math.random()
        .toString(36)
        .slice(2)}.jpg`;

      const { error: uploadError } = await supabase.storage
        .from(BUCKET)
        .upload(fileName, resized, {
          contentType: "image/jpeg",
          upsert: false,
        });

      if (uploadError) throw uploadError;

      const { data: urlData } = supabase.storage
        .from(BUCKET)
        .getPublicUrl(fileName);

      const { error: insertError } = await supabase.from("cards").insert({
        name: cardName.trim(),
        rarity: cardRarity,
        image_url: urlData.publicUrl,
        storage_path: fileName,
      });

      if (insertError) throw insertError;

      setCardName("");
      setCardRarity("Commun");
      setCardImage(null);
      setMessage("Carte ajoutée !");
      await fetchCards();
    } catch (error) {
      console.error(error);
      setErrorMessage(error.message || "Erreur lors de l'ajout.");
    }

    setAddingCard(false);
  }

  async function deleteCard(card) {
    if (!isAdmin || !card) return;

    const confirmed = window.confirm(
      `Supprimer définitivement la carte ${card.name} ?`
    );

    if (!confirmed) return;

    setErrorMessage("");
    setMessage("");

    try {
      const { error: deleteError } = await supabase
        .from("cards")
        .delete()
        .eq("id", card.id);

      if (deleteError) throw deleteError;

      if (card.storage_path) {
        await supabase.storage.from(BUCKET).remove([card.storage_path]);
      }

      setMessage("Carte supprimée.");
      await fetchCards();
      await fetchMyCollection();
    } catch (error) {
      console.error(error);
      setErrorMessage(error.message || "Erreur de suppression.");
    }
  }

  const canOpenPack = user && packCount > 0 && !isOpening;

  if (loading) {
    return (
      <div className="app-loading">
        <h1>PACK CLUB</h1>
        <p>Chargement...</p>
      </div>
    );
  }

  return (
    <div className="app">
      <header className="topbar">
        <div className="logo">
          <span>PACK</span> CLUB
        </div>

        <div className="topbar-right">
          {user ? (
            <>
              <span className="user-tag">
                {user.user_metadata?.display_name || user.email}
              </span>
              <button className="secondary-button" onClick={logout}>
                Déconnexion
              </button>
            </>
          ) : (
            <a href="#account" className="secondary-button">
              Mon compte
            </a>
          )}
        </div>
      </header>

      <main>
        <section className="hero">
          <div className="hero-content">
            <p className="eyebrow">COLLECT · OPEN · REPEAT</p>
            <h1>
              PACK <span>CLUB</span>
            </h1>
            <p className="hero-description">
              Collectionne les membres du club. Ouvre tes packs,
              découvre les raretés et complète ta collection.
            </p>
          </div>
        </section>

        {(message || errorMessage) && (
          <div className={`notice ${errorMessage ? "error" : "success"}`}>
            {errorMessage || message}
          </div>
        )}

        {/* PACK OPENING */}
        <section className="packs-section" id="packs">
          <div className="section-heading">
            <div>
              <p className="eyebrow">TON INVENTAIRE</p>
              <h2>Les packs</h2>
            </div>
          </div>

          <div className="pack-panel">
            <div className={`booster ${isOpening ? "opening" : ""}`}>
              <div className="booster-shine"></div>
              <div className="booster-content">
                <span className="booster-label">PACK</span>
                <span className="booster-title">CLUB</span>
                <span className="booster-bottom">COLLECTOR EDITION</span>
              </div>
            </div>

            <div className="pack-info">
              <p className="eyebrow">STOCK DISPONIBLE</p>

              <div className="pack-stock">
                <span className="stock-number">{user ? packCount : 0}</span>
                <span className="stock-total">/ 10 PACKS</span>
              </div>

              <div className="stock-bar">
                <div
                  className="stock-bar-fill"
                  style={{
                    width: `${Math.min(100, (packCount / 10) * 100)}%`,
                  }}
                />
              </div>

              <p className="pack-timer">
                {!user
                  ? "Connecte-toi pour obtenir tes packs"
                  : packCount >= 10
                  ? "Stock maximum atteint"
                  : `Prochain pack dans ${formatTime(secondsUntilNext)}`}
              </p>

              <p className="pack-description">
                +1 pack toutes les 2 minutes · Maximum 10
              </p>

              <button
                className={`open-pack-button ${
                  isOpening ? "opening-button" : ""
                }`}
                onClick={openPack}
                disabled={!canOpenPack}
              >
                {isOpening
                  ? "OUVERTURE..."
                  : packCount > 0
                  ? "OUVRIR UN PACK"
                  : "AUCUN PACK DISPONIBLE"}
              </button>
            </div>
          </div>

          {isOpening && (
            <div className="opening-message">
              <div className="opening-animation">
                <div className="opening-circle"></div>
              </div>
              <h3>Le pack s'ouvre...</h3>
              <p>Prépare-toi à découvrir tes cartes.</p>
            </div>
          )}

          {showReveal && packCards.length > 0 && (
            <div className="reveal-container">
              <div className="reveal-header">
                <p className="eyebrow">PACK OUVERT</p>
                <h2>TES NOUVELLES CARTES</h2>
              </div>

              <div className="reveal-grid">
                {packCards.map((card, index) => (
                  <div
                    className="reveal-card"
                    key={`${card.id}-${index}`}
                    style={{ animationDelay: `${index * 180}ms` }}
                  >
                    <Card card={card} />
                  </div>
                ))}
              </div>

              <button
                className="secondary-button"
                onClick={() => setShowReveal(false)}
              >
                FERMER
              </button>
            </div>
          )}
        </section>

        {/* COLLECTION */}
        <section className="collection-section" id="collection">
          <div className="section-heading">
            <div>
              <p className="eyebrow">TA COLLECTION</p>
              <h2>Les cartes</h2>
            </div>
          </div>

          {user && (
            <div className="collection-stats">
              <div className="stat-box">
                <span className="stat-number">{totalCards}</span>
                <span className="stat-label">Cartes obtenues</span>
              </div>

              <div className="stat-box">
                <span className="stat-number">{uniqueCards}</span>
                <span className="stat-label">Cartes uniques</span>
              </div>

              <div className="stat-box">
                <span className="stat-number">{cards.length}</span>
                <span className="stat-label">Cartes disponibles</span>
              </div>
            </div>
          )}

          {!user ? (
            <div className="empty-collection">
              <h3>Connecte-toi pour voir ta collection</h3>
              <p>Les cartes obtenues seront sauvegardées sur ton compte.</p>
            </div>
          ) : collectionLoading ? (
            <div className="empty-collection">Chargement de la collection...</div>
          ) : groupedCards.length === 0 ? (
            <div className="empty-collection">
              <h3>Ta collection est vide</h3>
              <p>Ouvre ton premier pack pour découvrir tes cartes.</p>
            </div>
          ) : (
            <div className="collection-grid">
              {groupedCards.map((card) => (
                <Card
                  key={card.id}
                  card={card}
                  count={card.count}
                />
              ))}
            </div>
          )}
        </section>

        {/* ADMIN */}
        {isAdmin && (
          <section className="admin-section" id="admin">
            <div className="section-heading">
              <div>
                <p className="eyebrow">ADMINISTRATION</p>
                <h2>Gestion des cartes</h2>
              </div>
            </div>

            <form className="admin-form" onSubmit={addCard}>
              <label>
                Nom de la carte
                <input
                  type="text"
                  value={cardName}
                  onChange={(e) => setCardName(e.target.value)}
                  placeholder="Nom"
                  required
                />
              </label>

              <label>
                Rareté
                <select
                  value={cardRarity}
                  onChange={(e) => setCardRarity(e.target.value)}
                >
                  <option value="Commun">Commun</option>
                  <option value="Rare">Rare</option>
                  <option value="Épique">Épique</option>
                  <option value="Légendaire">Légendaire</option>
                  <option value="Mythique">Mythique</option>
                </select>
              </label>

              <label>
                Image
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => setCardImage(e.target.files?.[0] || null)}
                  required
                />
              </label>

              <button
                type="submit"
                className="open-pack-button"
                disabled={addingCard}
              >
                {addingCard ? "AJOUT..." : "AJOUTER LA CARTE"}
              </button>
            </form>

            <div className="admin-card-list">
              {cards.map((card) => (
                <div className="admin-card-row" key={card.id}>
                  <div className="admin-card-info">
                    {card.image_url && (
                      <img src={card.image_url} alt="" />
                    )}
                    <div>
                      <strong>{card.name}</strong>
                      <span className={`rarity-text rarity-${rarityClass(card.rarity)}`}>
                        {card.rarity}
                      </span>
                    </div>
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
          </section>
        )}

        {/* AUTH */}
        {!user && (
          <section className="account-section" id="account">
            <div className="section-heading">
              <div>
                <p className="eyebrow">MEMBRE DU CLUB</p>
                <h2>{authMode === "login" ? "Connexion" : "Créer un compte"}</h2>
              </div>
            </div>

            <form className="auth-form" onSubmit={handleAuth}>
              {authMode === "signup" && (
                <label>
                  Pseudo
                  <input
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="Ton pseudo"
                    required
                  />
                </label>
              )}

              <label>
                Email
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Email"
                  required
                />
              </label>

              <label>
                Mot de passe
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Mot de passe"
                  required
                />
              </label>

              <button className="open-pack-button" type="submit">
                {authMode === "login" ? "SE CONNECTER" : "CRÉER MON COMPTE"}
              </button>

              <button
                type="button"
                className="auth-toggle"
                onClick={() => {
                  setAuthMode(authMode === "login" ? "signup" : "login");
                  setMessage("");
                  setErrorMessage("");
                }}
              >
                {authMode === "login"
                  ? "Pas encore de compte ? Inscris-toi"
                  : "Déjà un compte ? Connecte-toi"}
              </button>
            </form>
          </section>
        )}
      </main>

      <footer className="footer">
        <span>PACK CLUB</span>
        <p>Collect your club.</p>
      </footer>
    </div>
  );
}
