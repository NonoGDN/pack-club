
import React, { useEffect, useState } from "react";
import { supabase } from "./supabase";
import "./App.css";

const ADMIN_ID = "bae2a36d-22e2-47b8-9839-f0a84ae9a576";
const BUCKET = "card-images";
const COOLDOWN_MS = 2 * 60 * 1000;

const RARITY_ORDER = {
  mythique: 5,
  legendaire: 4,
  epique: 3,
  rare: 2,
  commun: 1,
};

function resizeImage(file) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    const reader = new FileReader();

    reader.onload = (event) => {
      image.src = event.target.result;
    };
    reader.onerror = reject;

    image.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = 800;
      canvas.height = 1000;

      const ctx = canvas.getContext("2d");
      const ratio = Math.max(800 / image.width, 1000 / image.height);
      const width = image.width * ratio;
      const height = image.height * ratio;

      ctx.drawImage(
        image,
        (800 - width) / 2,
        (1000 - height) / 2,
        width,
        height
      );

      canvas.toBlob(
        (blob) => {
          if (blob) resolve(blob);
          else reject(new Error("Impossible de convertir l'image."));
        },
        "image/jpeg",
        0.88
      );
    };

    image.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function rarityClass(rarity) {
  return (rarity || "commun")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

function formatTime(milliseconds) {
  const totalSeconds = Math.ceil(milliseconds / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;

  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

function formatCoins(value) {
  return Number(value || 0).toLocaleString("fr-FR");
}

function Card({ card, small = false, count = 1, isNew = false }) {
  if (!card) return null;

  return (
    <article
      className={`player-card rarity-${rarityClass(card.rarity)} ${
        small ? "small-card" : ""
      }`}
    >
      <div className="card-rarity">{card.rarity}</div>

      {isNew && <div className="new-badge">NEW</div>}

      <div className="card-image">
        {card.image_url ? (
          <img src={card.image_url} alt={card.name} />
        ) : (
          <div className="no-image">PACK CLUB</div>
        )}
      </div>

      <div className="card-name">{card.name}</div>

      {count > 1 && <div className="duplicate-badge">×{count}</div>}
    </article>
  );
}

export default function App() {
  const [user, setUser] = useState(null);

  const [cards, setCards] = useState([]);
  const [myCards, setMyCards] = useState([]);
  const [marketListings, setMarketListings] = useState([]);
  const [walletBalance, setWalletBalance] = useState(0);

  const [loading, setLoading] = useState(true);
  const [collectionLoading, setCollectionLoading] = useState(false);
  const [marketLoading, setMarketLoading] = useState(false);
  const [transactionLoading, setTransactionLoading] = useState("");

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

  const [lastPackAt, setLastPackAt] = useState(null);
  const [currentTime, setCurrentTime] = useState(Date.now());

  const isAdmin = user?.id === ADMIN_ID;

  const cooldownRemaining = lastPackAt
    ? Math.max(
        0,
        COOLDOWN_MS - (currentTime - new Date(lastPackAt).getTime())
      )
    : 0;

  const canOpenPack = user && cooldownRemaining === 0 && !isOpening;

  const groupedCards = Object.values(
    myCards.reduce((groups, card) => {
      if (!groups[card.id]) {
        groups[card.id] = {
          ...card,
          count: 0,
        };
      }

      groups[card.id].count += 1;
      return groups;
    }, {})
  ).sort((a, b) => {
    const rarityA = RARITY_ORDER[rarityClass(a.rarity)] || 0;
    const rarityB = RARITY_ORDER[rarityClass(b.rarity)] || 0;

    return rarityB - rarityA || a.name.localeCompare(b.name);
  });

  const totalCards = myCards.length;
  const differentCards = groupedCards.length;

  useEffect(() => {
    let mounted = true;

    async function getInitialSession() {
      const { data } = await supabase.auth.getSession();

      if (mounted) {
        setUser(data.session?.user ?? null);
        setLoading(false);
      }
    }

    getInitialSession();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    fetchCards();
  }, []);

  useEffect(() => {
    if (user) {
      loadPlayerData();
    } else {
      setMyCards([]);
      setMarketListings([]);
      setWalletBalance(0);
      setLastPackAt(null);
    }
  }, [user]);

  useEffect(() => {
    const interval = setInterval(() => {
      setCurrentTime(Date.now());
    }, 1000);

    return () => clearInterval(interval);
  }, []);

  async function fetchCards() {
    const { data, error } = await supabase
      .from("cards")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) {
      setErrorMessage("Erreur de chargement des cartes : " + error.message);
    } else {
      setCards(data || []);
    }
  }

  async function fetchWallet() {
    if (!user) return;

    const { data, error } = await supabase
      .from("wallets")
      .select("balance")
      .eq("user_id", user.id)
      .maybeSingle();

    if (error) {
      setErrorMessage("Erreur du portefeuille : " + error.message);
      return;
    }

    setWalletBalance(data?.balance ?? 0);
  }

  async function fetchMyCollection() {
    if (!user) return [];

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
      setErrorMessage("Erreur de collection : " + error.message);
      setCollectionLoading(false);
      return [];
    }

    const collection = (data || [])
      .filter((item) => item.cards)
      .map((item) => ({
        ...item.cards,
        collection_id: item.id,
        obtained_at: item.obtained_at,
      }));

    setMyCards(collection);

    if (collection.length > 0) {
      setLastPackAt(collection[0].obtained_at);
    } else {
      setLastPackAt(null);
    }

    setCollectionLoading(false);
    return collection;
  }

  async function fetchMarketplace() {
    if (!user) return;

    setMarketLoading(true);

    const { data, error } = await supabase
      .from("marketplace_listings")
      .select(`
        id,
        user_card_id,
        card_id,
        seller_id,
        price,
        status,
        created_at,
        cards (
          id,
          name,
          rarity,
          image_url
        )
      `)
      .eq("status", "active")
      .order("created_at", { ascending: false });

    if (error) {
      setErrorMessage("Erreur du marketplace : " + error.message);
    } else {
      setMarketListings(
        (data || []).filter((listing) => listing.cards)
      );
    }

    setMarketLoading(false);
  }

  async function loadPlayerData() {
    await Promise.all([
      fetchWallet(),
      fetchMyCollection(),
      fetchMarketplace(),
    ]);
  }

  async function handleAuth(event) {
    event.preventDefault();
    setMessage("");
    setErrorMessage("");

    if (!email.trim() || !password) {
      setErrorMessage("Remplis tous les champs.");
      return;
    }

    if (authMode === "signup") {
      if (username.trim().length < 3) {
        setErrorMessage("Ton pseudo doit contenir au moins 3 caractères.");
        return;
      }

      if (password.length < 6) {
        setErrorMessage("Ton mot de passe doit contenir au moins 6 caractères.");
        return;
      }

      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          data: {
            display_name: username.trim(),
          },
        },
      });

      if (error) {
        setErrorMessage(error.message);
      } else if (data.session) {
        setMessage("Compte créé avec succès !");
        setUsername("");
        setEmail("");
        setPassword("");
      } else {
        setMessage(
          "Compte créé ! Vérifie tes e-mails pour confirmer ton inscription."
        );
      }
    } else {
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (error) {
        setErrorMessage(error.message);
      } else {
        setMessage("Connexion réussie !");
        setPassword("");
      }
    }
  }

  async function logout() {
    const { error } = await supabase.auth.signOut();

    if (error) {
      setErrorMessage(error.message);
    } else {
      setMessage("Tu es déconnecté.");
      setPackCards([]);
      setShowReveal(false);
    }
  }

  async function openPack() {
    if (!user) {
      setErrorMessage("Connecte-toi pour ouvrir un pack !");
      document.getElementById("compte")?.scrollIntoView({
        behavior: "smooth",
      });
      return;
    }

    if (isOpening) return;

    if (cooldownRemaining > 0) {
      setErrorMessage(
        `Tu dois encore attendre ${formatTime(cooldownRemaining)}.`
      );
      return;
    }

    setErrorMessage("");
    setMessage("");
    setIsOpening(true);
    setShowReveal(false);
    setPackCards([]);

    const previousIds = new Set(myCards.map((card) => card.id));

    const { data, error } = await supabase.rpc("open_pack");

    if (error) {
      await fetchMyCollection();
      setIsOpening(false);

      if (error.message.includes("COOLDOWN")) {
        setErrorMessage(
          "Ton prochain pack sera disponible dans quelques instants."
        );
      } else {
        setErrorMessage("Impossible d'ouvrir le pack : " + error.message);
      }
      return;
    }

    if (!data || data.length === 0) {
      setIsOpening(false);
      setErrorMessage("Aucune carte obtenue. Vérifie ton catalogue.");
      return;
    }

    const revealedCards = data.map((card) => ({
      ...card,
      isNew: !previousIds.has(card.id),
    }));

    setPackCards(revealedCards);

    setTimeout(async () => {
      setIsOpening(false);
      setShowReveal(true);
      await fetchMyCollection();
    }, 1600);
  }

  async function sellCard(card) {
    if (!user || !card.collection_id) return;

    const rawPrice = window.prompt(
      `À quel prix veux-tu vendre "${card.name}" ?\n\nIndique le prix en PACK COINS (PC).`
    );

    if (rawPrice === null) return;

    const price = Number(rawPrice);

    if (!Number.isSafeInteger(price) || price <= 0) {
      setErrorMessage("Entre un prix entier supérieur à 0 PC.");
      return;
    }

    setErrorMessage("");
    setMessage("");
    setTransactionLoading(card.collection_id);

    const { error } = await supabase.rpc(
      "create_marketplace_listing",
      {
        p_user_card_id: card.collection_id,
        p_price: price,
      }
    );

    if (error) {
      setErrorMessage("Impossible de mettre la carte en vente : " + error.message);
    } else {
      setMessage(`${card.name} est maintenant en vente pour ${formatCoins(price)} PC !`);
      await Promise.all([
        fetchMyCollection(),
        fetchMarketplace(),
      ]);
    }

    setTransactionLoading("");
  }

  async function cancelListing(listing) {
    const confirmed = window.confirm(
      `Retirer "${listing.cards.name}" du marketplace ?`
    );

    if (!confirmed) return;

    setErrorMessage("");
    setMessage("");
    setTransactionLoading(listing.id);

    const { error } = await supabase.rpc(
      "cancel_marketplace_listing",
      {
        p_listing_id: listing.id,
      }
    );

    if (error) {
      setErrorMessage("Impossible de retirer l'annonce : " + error.message);
    } else {
      setMessage("Annonce retirée. Ta carte est de nouveau disponible dans ta collection.");
      await Promise.all([
        fetchMyCollection(),
        fetchMarketplace(),
      ]);
    }

    setTransactionLoading("");
  }

  async function buyListing(listing) {
    if (!user) {
      setErrorMessage("Connecte-toi pour acheter une carte.");
      return;
    }

    if (listing.seller_id === user.id) {
      setErrorMessage("Tu ne peux pas acheter ta propre carte.");
      return;
    }

    if (Number(walletBalance) < Number(listing.price)) {
      setErrorMessage("Tu n'as pas assez de PACK COINS pour cet achat.");
      return;
    }

    const confirmed = window.confirm(
      `Acheter "${listing.cards.name}" pour ${formatCoins(listing.price)} PC ?`
    );

    if (!confirmed) return;

    setErrorMessage("");
    setMessage("");
    setTransactionLoading(listing.id);

    const { error } = await supabase.rpc(
      "buy_marketplace_listing",
      {
        p_listing_id: listing.id,
      }
    );

    if (error) {
      setErrorMessage("Achat impossible : " + error.message);
    } else {
      setMessage(`Félicitations ! Tu as acheté ${listing.cards.name} !`);
      await Promise.all([
        fetchWallet(),
        fetchMyCollection(),
        fetchMarketplace(),
      ]);
    }

    setTransactionLoading("");
  }

  async function addCard(event) {
    event.preventDefault();
    setErrorMessage("");
    setMessage("");

    if (!cardName.trim() || !cardImage) {
      setErrorMessage("Ajoute un nom et une image à ta carte.");
      return;
    }

    setAddingCard(true);

    try {
      const resizedImage = await resizeImage(cardImage);
      const filePath = `${crypto.randomUUID()}.jpg`;

      const { error: uploadError } = await supabase.storage
        .from(BUCKET)
        .upload(filePath, resizedImage, {
          contentType: "image/jpeg",
          upsert: false,
        });

      if (uploadError) throw uploadError;

      const { data: publicData } = supabase.storage
        .from(BUCKET)
        .getPublicUrl(filePath);

      const { error: insertError } = await supabase.from("cards").insert({
        name: cardName.trim(),
        rarity: cardRarity,
        image_url: publicData.publicUrl,
        storage_path: filePath,
      });

      if (insertError) {
        await supabase.storage.from(BUCKET).remove([filePath]);
        throw insertError;
      }

      setCardName("");
      setCardRarity("Commun");
      setCardImage(null);

      const fileInput = document.getElementById("card-file");
      if (fileInput) fileInput.value = "";

      setMessage("Carte ajoutée au catalogue !");
      await fetchCards();
    } catch (error) {
      setErrorMessage("Erreur : " + error.message);
    }

    setAddingCard(false);
  }

  async function deleteCard(card) {
    const confirmed = window.confirm(`Supprimer la carte "${card.name}" ?`);
    if (!confirmed) return;

    setErrorMessage("");
    setMessage("");

    const { error } = await supabase
      .from("cards")
      .delete()
      .eq("id", card.id);

    if (error) {
      setErrorMessage("Erreur de suppression : " + error.message);
      return;
    }

    if (card.storage_path) {
      await supabase.storage.from(BUCKET).remove([card.storage_path]);
    }

    setMessage("Carte supprimée.");
    await fetchCards();
  }

  const displayName =
    user?.user_metadata?.display_name ||
    user?.email?.split("@")[0] ||
    "Joueur";

  const myListings = marketListings.filter(
    (listing) => listing.seller_id === user?.id
  );

  const otherListings = marketListings.filter(
    (listing) => listing.seller_id !== user?.id
  );

  if (loading) {
    return (
      <main className="loading-screen">
        <div className="loading-logo">
          PACK<span>CLUB</span>
        </div>
        <p>Chargement...</p>
      </main>
    );
  }

  return (
    <div className="app">
      <header className="topbar">
        <a className="logo" href="#accueil">
          PACK<span>CLUB</span>
        </a>

        <nav>
          <a href="#accueil">Accueil</a>
          <a href="#packs">Packs</a>
          <a href="#collection">Collection</a>
          {user && <a href="#marketplace">Marketplace</a>}
          {isAdmin && <a href="#administration">Admin</a>}
        </nav>

        <div className="header-actions">
          {user && (
            <a className="coin-balance" href="#compte" title="Mon portefeuille">
              <span>◈</span>
              {formatCoins(walletBalance)} PC
            </a>
          )}

          {user ? (
            <button className="header-button" onClick={logout}>
              Déconnexion
            </button>
          ) : (
            <a className="header-button" href="#compte">
              Connexion
            </a>
          )}
        </div>
      </header>

      <main>
        <section className="hero" id="accueil">
          <div className="hero-content">
            <div className="eyebrow">TON UNIVERS. TES CARTES.</div>
            <h1>
              BIENVENUE SUR
              <br />
              <span>PACK CLUB.</span>
            </h1>
            <p>
              Ouvre tes packs, découvre de nouvelles cartes et construis
              ta collection.
            </p>
            <a className="primary-button" href="#packs">
              DÉCOUVRIR LES PACKS
            </a>
          </div>

          <div className="hero-decoration">
            <div className="hero-card hero-card-back">PC</div>
            <div className="hero-card hero-card-front">
              <span>PACK</span>
              <strong>CLUB</strong>
              <small>COLLECTOR EDITION</small>
            </div>
          </div>
        </section>

        {(message || errorMessage) && (
          <div className={`notice ${errorMessage ? "notice-error" : ""}`}>
            {errorMessage || message}
            <button
              onClick={() => {
                setMessage("");
                setErrorMessage("");
              }}
            >
              ×
            </button>
          </div>
        )}

        <section className="packs-section section" id="packs">
          <div className="section-heading">
            <div className="eyebrow">TENTE TA CHANCE</div>
            <h2>OUVRE UN PACK</h2>
            <p>Chaque pack contient 5 cartes à découvrir.</p>
          </div>

          <div className={`booster ${isOpening ? "booster-opening" : ""}`}>
            <div className="booster-shine"></div>
            <div className="booster-content">
              <span>PACK</span>
              <strong>CLUB</strong>
              <small>5 CARTES À COLLECTIONNER</small>
            </div>
          </div>

          <button
            className="primary-button open-button"
            onClick={openPack}
            disabled={!canOpenPack}
          >
            {isOpening
              ? "OUVERTURE EN COURS..."
              : !user
                ? "CONNECTE-TOI POUR JOUER"
                : cooldownRemaining > 0
                  ? `PROCHAIN PACK DANS ${formatTime(cooldownRemaining)}`
                  : "OUVRIR UN PACK"}
          </button>

          {user && cooldownRemaining > 0 && (
            <div className="cooldown-panel">
              <span className="cooldown-label">
                PROCHAIN PACK DISPONIBLE DANS
              </span>
              <strong>{formatTime(cooldownRemaining)}</strong>
              <div className="cooldown-track">
                <div
                  className="cooldown-progress"
                  style={{
                    width: `${
                      100 - (cooldownRemaining / COOLDOWN_MS) * 100
                    }%`,
                  }}
                />
              </div>
            </div>
          )}

          {!user && (
            <p className="subtle-text">
              Tu dois être connecté pour conserver tes cartes.
            </p>
          )}

          {isOpening && (
            <div className="opening-message">
              <div className="loader"></div>
              <p>TON PACK EST EN TRAIN DE S'OUVRIR...</p>
            </div>
          )}

          {showReveal && packCards.length > 0 && (
            <div className="reveal-section">
              <div className="eyebrow">CONTENU DU PACK</div>
              <h3>FÉLICITATIONS !</h3>

              <div className="cards-grid reveal-grid">
                {packCards.map((card, index) => (
                  <div
                    className="reveal-card"
                    style={{ animationDelay: `${index * 150}ms` }}
                    key={`${card.id}-${index}`}
                  >
                    <Card card={card} isNew={card.isNew} />
                  </div>
                ))}
              </div>

              <p className="subtle-text">
                Tes cartes ont été ajoutées à ta collection.
              </p>
            </div>
          )}
        </section>

        <section className="collection-section section" id="collection">
          <div className="section-heading">
            <div className="eyebrow">TES CARTES, TON HISTOIRE</div>
            <h2>MA COLLECTION</h2>
            <p>
              {user
                ? `Collection de ${displayName}`
                : "Connecte-toi pour retrouver tes cartes."}
            </p>
          </div>

          {!user ? (
            <a href="#compte" className="secondary-button">
              ME CONNECTER
            </a>
          ) : collectionLoading ? (
            <p className="subtle-text">Chargement de ta collection...</p>
          ) : myCards.length === 0 ? (
            <div className="empty-collection">
              <div className="empty-icon">✦</div>
              <h3>TA COLLECTION EST VIDE</h3>
              <p>Ouvre ton premier pack pour obtenir tes cartes.</p>
              <a href="#packs" className="primary-button">
                OUVRIR UN PACK
              </a>
            </div>
          ) : (
            <>
              <div className="collection-stats">
                <div className="stat-box">
                  <strong>{totalCards}</strong>
                  <span>CARTES OBTENUES</span>
                </div>
                <div className="stat-box">
                  <strong>{differentCards}</strong>
                  <span>CARTES DIFFÉRENTES</span>
                </div>
                <div className="stat-box">
                  <strong>{totalCards - differentCards}</strong>
                  <span>DOUBLONS</span>
                </div>
              </div>

              <div className="collection-order-label">
                <span>CLASSEMENT</span>
                <strong>DU PLUS RARE AU PLUS COMMUN</strong>
              </div>

              <div className="cards-grid collection-grid">
                {groupedCards.map((card) => {
                  const isListed = myListings.some(
                    (listing) => listing.user_card_id === card.collection_id
                  );

                  return (
                    <div className="collection-card-wrapper" key={card.id}>
                      <Card
                        card={card}
                        small
                        count={card.count}
                      />

                      {isListed ? (
                        <span className="listed-label">EN VENTE</span>
                      ) : (
                        <button
                          className="sell-card-button"
                          onClick={() => sellCard(card)}
                          disabled={transactionLoading === card.collection_id}
                        >
                          {transactionLoading === card.collection_id
                            ? "MISE EN VENTE..."
                            : "VENDRE UNE CARTE"}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </section>

        {user && (
          <section className="marketplace-section section" id="marketplace">
            <div className="section-heading">
              <div className="eyebrow">ACHÈTE. VENDS. ÉCHANGE.</div>
              <h2>MARKETPLACE</h2>
              <p>
                Découvre les cartes mises en vente par les autres joueurs.
              </p>
            </div>

            <div className="market-wallet">
              <span>TON PORTEFEUILLE</span>
              <strong>◈ {formatCoins(walletBalance)} PC</strong>
            </div>

            <div className="market-toolbar">
              <div>
                <strong>LES ANNONCES</strong>
                <span>{otherListings.length} carte(s) disponible(s)</span>
              </div>

              <button
                className="secondary-button"
                onClick={() => {
                  fetchMarketplace();
                  fetchWallet();
                }}
                disabled={marketLoading}
              >
                {marketLoading ? "ACTUALISATION..." : "ACTUALISER"}
              </button>
            </div>

            {marketLoading ? (
              <p className="subtle-text">Chargement du marketplace...</p>
            ) : otherListings.length === 0 ? (
              <div className="market-empty">
                <div className="empty-icon">◈</div>
                <h3>AUCUNE ANNONCE POUR LE MOMENT</h3>
                <p>
                  Les cartes mises en vente par les joueurs apparaîtront ici.
                </p>
              </div>
            ) : (
              <div className="market-grid">
                {otherListings.map((listing) => (
                  <article className="market-card" key={listing.id}>
                    <Card card={listing.cards} small />

                    <div className="market-card-info">
                      <span className="market-seller">VENDEUR</span>
                      <strong>JOUEUR PACK CLUB</strong>
                      <div className="market-price">
                        ◈ {formatCoins(listing.price)} PC
                      </div>

                      <button
                        className="market-buy-button"
                        onClick={() => buyListing(listing)}
                        disabled={
                          transactionLoading === listing.id ||
                          Number(walletBalance) < Number(listing.price)
                        }
                      >
                        {transactionLoading === listing.id
                          ? "ACHAT..."
                          : Number(walletBalance) < Number(listing.price)
                            ? "PC INSUFFISANTS"
                            : "ACHETER"}
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )}

            <div className="my-listings">
              <div className="market-toolbar">
                <div>
                  <strong>MES ANNONCES</strong>
                  <span>{myListings.length} carte(s) en vente</span>
                </div>
              </div>

              {myListings.length === 0 ? (
                <p className="subtle-text">
                  Tu n'as aucune carte en vente actuellement.
                </p>
              ) : (
                <div className="my-listings-grid">
                  {myListings.map((listing) => (
                    <div className="my-listing-row" key={listing.id}>
                      <img
                        src={listing.cards.image_url}
                        alt={listing.cards.name}
                      />

                      <div>
                        <strong>{listing.cards.name}</strong>
                        <span>{listing.cards.rarity}</span>
                        <b>◈ {formatCoins(listing.price)} PC</b>
                      </div>

                      <button
                        className="delete-button"
                        onClick={() => cancelListing(listing)}
                        disabled={transactionLoading === listing.id}
                      >
                        {transactionLoading === listing.id
                          ? "..."
                          : "RETIRER"}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
        )}

        <section className="account-section section" id="compte">
          <div className="section-heading">
            <div className="eyebrow">REJOINS LE CLUB</div>
            <h2>MON COMPTE</h2>
          </div>

          {user ? (
            <div className="account-card">
              <div className="account-avatar">
                {displayName.charAt(0).toUpperCase()}
              </div>
              <h3>BIENVENUE, {displayName.toUpperCase()}</h3>
              <p>{user.email}</p>

              <div className="account-wallet">
                <span>MON PORTEFEUILLE</span>
                <strong>◈ {formatCoins(walletBalance)} PC</strong>
              </div>

              {isAdmin && <span className="admin-label">ADMINISTRATEUR</span>}

              <button className="secondary-button" onClick={logout}>
                SE DÉCONNECTER
              </button>
            </div>
          ) : (
            <div className="auth-card">
              <div className="auth-tabs">
                <button
                  className={authMode === "login" ? "auth-tab active" : "auth-tab"}
                  onClick={() => {
                    setAuthMode("login");
                    setErrorMessage("");
                    setMessage("");
                  }}
                >
                  CONNEXION
                </button>

                <button
                  className={authMode === "signup" ? "auth-tab active" : "auth-tab"}
                  onClick={() => {
                    setAuthMode("signup");
                    setErrorMessage("");
                    setMessage("");
                  }}
                >
                  INSCRIPTION
                </button>
              </div>

              <form onSubmit={handleAuth}>
                {authMode === "signup" && (
                  <label>
                    Pseudo
                    <input
                      type="text"
                      value={username}
                      onChange={(event) => setUsername(event.target.value)}
                      placeholder="Ton pseudo"
                      minLength={3}
                      required
                    />
                  </label>
                )}

                <label>
                  Adresse e-mail
                  <input
                    type="email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    placeholder="exemple@email.com"
                    required
                  />
                </label>

                <label>
                  Mot de passe
                  <input
                    type="password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    placeholder="6 caractères minimum"
                    minLength={6}
                    required
                  />
                </label>

                <button className="primary-button auth-submit" type="submit">
                  {authMode === "login"
                    ? "SE CONNECTER"
                    : "CRÉER MON COMPTE"}
                </button>
              </form>
            </div>
          )}
        </section>

        {isAdmin && (
          <section className="admin-section section" id="administration">
            <div className="section-heading">
              <div className="eyebrow">ESPACE PRIVÉ</div>
              <h2>ADMINISTRATION</h2>
              <p>Ajoute et gère les cartes du catalogue.</p>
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
    </div>
  );
}
