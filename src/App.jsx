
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

const RARITY_STATS = [
  { key: "commun", label: "COMMUNES" },
  { key: "rare", label: "RARES" },
  { key: "epique", label: "ÉPIQUES" },
  { key: "legendaire", label: "LÉGENDAIRES" },
  { key: "mythique", label: "MYTHIQUES" },
];

let sharedAudioContext = null;

function playGameSound(kind = "click", rarity = "commun", enabled = true) {
  if (!enabled || typeof window === "undefined") return;

  try {
    const AudioContextClass =
      window.AudioContext || window.webkitAudioContext;

    if (!AudioContextClass) return;

    if (!sharedAudioContext) {
      sharedAudioContext = new AudioContextClass();
    }

    const context = sharedAudioContext;

    if (context.state === "suspended") {
      context.resume();
    }

    const rarityTones = {
      commun: [420],
      rare: [520, 680],
      epique: [580, 760, 920],
      legendaire: [650, 850, 1050],
      mythique: [520, 740, 980, 1250],
    };

    let tones = [440];

    if (kind === "card") {
      tones = rarityTones[rarityClass(rarity)] || [420];
    } else if (kind === "pack") {
      tones = [330, 440, 550, 660];
    } else if (kind === "reveal") {
      tones = rarityTones[rarityClass(rarity)] || [520, 680];
    } else if (kind === "trade") {
      tones = [520, 660, 880];
    } else if (kind === "success") {
      tones = [660, 880, 1100];
    } else if (kind === "error") {
      tones = [260, 190];
    }

    const start = context.currentTime;

    tones.forEach((frequency, index) => {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      const toneStart = start + index * 0.11;

      oscillator.type = kind === "error" ? "triangle" : "sine";
      oscillator.frequency.setValueAtTime(frequency, toneStart);

      gain.gain.setValueAtTime(0.0001, toneStart);
      gain.gain.exponentialRampToValueAtTime(0.11, toneStart + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0001, toneStart + 0.2);

      oscillator.connect(gain);
      gain.connect(context.destination);

      oscillator.start(toneStart);
      oscillator.stop(toneStart + 0.22);
    });
  } catch (error) {
    console.warn("Son indisponible :", error);
  }
}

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

function Card({
  card,
  small = false,
  count = 1,
  isNew = false,
  onClick,
  interactive = true,
}) {
  if (!card) return null;

  return (
    <article
      className={`player-card rarity-${rarityClass(card.rarity)} ${
        small ? "small-card" : ""
      } ${interactive && onClick ? "card-clickable" : ""}`}
      onClick={interactive ? onClick : undefined}
      onKeyDown={
        interactive && onClick
          ? (event) => {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                onClick();
              }
            }
          : undefined
      }
      role={interactive && onClick ? "button" : undefined}
      tabIndex={interactive && onClick ? 0 : undefined}
      aria-label={
        interactive && onClick ? `Voir la carte ${card.name}` : undefined
      }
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

function TradeCardPreview({ image, name, rarity }) {
  return (
    <div className="trade-card-preview">
      {image ? (
        <img src={image} alt={name} />
      ) : (
        <div className="trade-no-image">PC</div>
      )}
      <div>
        <strong>{name || "Carte inconnue"}</strong>
        <span className={`trade-rarity rarity-text-${rarityClass(rarity)}`}>
          {rarity || "Commun"}
        </span>
      </div>
    </div>
  );
}

export default function App() {
  const [user, setUser] = useState(null);
  const [cards, setCards] = useState([]);
  const [myCards, setMyCards] = useState([]);

  const [loading, setLoading] = useState(true);
  const [collectionLoading, setCollectionLoading] = useState(false);

  // État global du site : seul le compte administrateur peut le modifier.
  const [siteOpen, setSiteOpen] = useState(true);
  const [siteStatusLoading, setSiteStatusLoading] = useState(true);
  const [siteStatusBusy, setSiteStatusBusy] = useState(false);
  const [siteStatusError, setSiteStatusError] = useState("");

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

  const [selectedCard, setSelectedCard] = useState(null);
  const [soundEnabled, setSoundEnabled] = useState(true);

  const [playerSearch, setPlayerSearch] = useState("");
  const [playerResults, setPlayerResults] = useState([]);
  const [selectedPlayer, setSelectedPlayer] = useState(null);
  const [selectedPlayerCards, setSelectedPlayerCards] = useState([]);
  const [selectedOfferedId, setSelectedOfferedId] = useState("");
  const [selectedRequestedId, setSelectedRequestedId] = useState("");
  const [tradeRequests, setTradeRequests] = useState([]);
  const [tradeLoading, setTradeLoading] = useState(false);
  const [tradeBusy, setTradeBusy] = useState(false);
  const [searchingPlayers, setSearchingPlayers] = useState(false);

  // Gestion des bannissements depuis l'administration.
  const [adminPlayerSearch, setAdminPlayerSearch] = useState("");
  const [adminPlayerResults, setAdminPlayerResults] = useState([]);
  const [adminPlayerLoading, setAdminPlayerLoading] = useState(false);
  const [adminBanBusy, setAdminBanBusy] = useState("");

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

  // Statistiques du catalogue : toutes les cartes créées, pas les cartes obtenues.
  const createdCardsTotal = cards.length;

  const createdCardsByRarity = RARITY_STATS.map((rarity) => ({
    ...rarity,
    count: cards.filter(
      (card) => rarityClass(card.rarity) === rarity.key
    ).length,
  }));

  const incomingTrades = tradeRequests.filter(
    (trade) => trade.receiver_id === user?.id && trade.status === "pending"
  );

  const outgoingTrades = tradeRequests.filter(
    (trade) => trade.sender_id === user?.id && trade.status === "pending"
  );

  const tradeHistory = tradeRequests.filter(
    (trade) => trade.status !== "pending"
  );

  // Récupère l'état du site au chargement puis le vérifie régulièrement.
  // En cas d'erreur, les visiteurs ne peuvent pas accéder au jeu par défaut.
  useEffect(() => {
    let active = true;

    async function refreshSiteStatus() {
      const { data, error } = await supabase.rpc("get_site_status");

      if (!active) return;

      if (error || typeof data !== "boolean") {
        setSiteOpen(false);
        setSiteStatusError(
          error?.message || "Le statut du site n'a pas pu être vérifié."
        );
      } else {
        setSiteOpen(data);
        setSiteStatusError("");
      }

      setSiteStatusLoading(false);
    }

    refreshSiteStatus();
    const interval = setInterval(refreshSiteStatus, 5000);

    return () => {
      active = false;
      clearInterval(interval);
    };
  }, []);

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
    let active = true;

    async function checkBanStatus() {
      if (!user) return;

      const { data, error } = await supabase.rpc("is_user_banned", {
        p_user_id: user.id,
      });

      if (!active) return;

      if (error) {
        console.error("Vérification du bannissement impossible :", error);
        return;
      }

      if (data === true) {
        setErrorMessage("Ton compte a été suspendu. Tu vas être déconnecté.");
        await supabase.auth.signOut();
      }
    }

    checkBanStatus();

    return () => {
      active = false;
    };
  }, [user]);

  useEffect(() => {
    if (user) {
      fetchMyCollection();
      fetchTradeRequests();
    } else {
      setMyCards([]);
      setLastPackAt(null);
      setTradeRequests([]);
      setPlayerResults([]);
      setSelectedPlayer(null);
      setSelectedPlayerCards([]);
    }
  }, [user]);

  useEffect(() => {
    const interval = setInterval(() => {
      setCurrentTime(Date.now());
    }, 1000);

    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    function handleEscape(event) {
      if (event.key === "Escape") {
        setSelectedCard(null);
      }
    }

    window.addEventListener("keydown", handleEscape);

    return () => {
      window.removeEventListener("keydown", handleEscape);
    };
  }, []);

  function playSound(kind, rarity) {
    playGameSound(kind, rarity, soundEnabled);
  }

  function openCardZoom(card) {
    setSelectedCard(card);
    playSound("card", card.rarity);
  }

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

  async function fetchTradeRequests() {
    if (!user) return;

    setTradeLoading(true);

    const { data, error } = await supabase.rpc("list_trade_requests");

    if (error) {
      setErrorMessage("Erreur de chargement des échanges : " + error.message);
    } else {
      setTradeRequests(data || []);
    }

    setTradeLoading(false);
  }

  async function searchPlayers(event) {
    event?.preventDefault();

    if (!playerSearch.trim()) {
      setErrorMessage("Entre un pseudo pour rechercher un joueur.");
      return;
    }

    setErrorMessage("");
    setSearchingPlayers(true);
    setPlayerResults([]);
    setSelectedPlayer(null);
    setSelectedPlayerCards([]);

    const { data, error } = await supabase.rpc("search_trade_players", {
      p_query: playerSearch.trim(),
    });

    if (error) {
      setErrorMessage("Erreur de recherche : " + error.message);
    } else {
      setPlayerResults(data || []);

      if (!data || data.length === 0) {
        setMessage("Aucun joueur trouvé.");
      }
    }

    setSearchingPlayers(false);
  }

  async function selectTradePlayer(player) {
    setErrorMessage("");
    setMessage("");
    setSelectedPlayer(player);
    setSelectedPlayerCards([]);
    setSelectedRequestedId("");

    const { data, error } = await supabase.rpc(
      "get_trade_player_cards",
      {
        p_user_id: player.user_id,
      }
    );

    if (error) {
      setErrorMessage(
        "Impossible de charger les cartes de ce joueur : " + error.message
      );
      return;
    }

    setSelectedPlayerCards(data || []);
  }

  async function createTrade() {
    if (!selectedPlayer || !selectedOfferedId || !selectedRequestedId) {
      setErrorMessage("Sélectionne les deux cartes pour proposer un échange.");
      return;
    }

    setTradeBusy(true);
    setErrorMessage("");
    setMessage("");

    const { error } = await supabase.rpc("create_trade_request", {
      p_receiver_id: selectedPlayer.user_id,
      p_offered_id: selectedOfferedId,
      p_requested_id: selectedRequestedId,
    });

    if (error) {
      setErrorMessage("Impossible d'envoyer l'échange : " + error.message);
      playSound("error");
    } else {
      setMessage(`Proposition envoyée à ${selectedPlayer.username} !`);
      playSound("trade");

      setSelectedPlayer(null);
      setSelectedPlayerCards([]);
      setSelectedOfferedId("");
      setSelectedRequestedId("");
      setPlayerSearch("");
      setPlayerResults([]);

      await fetchTradeRequests();
    }

    setTradeBusy(false);
  }

  async function respondToTrade(trade, accept) {
    setTradeBusy(true);
    setErrorMessage("");
    setMessage("");

    const { error } = await supabase.rpc("respond_trade_request", {
      p_request_id: trade.id,
      p_accept: accept,
    });

    if (error) {
      setErrorMessage("Erreur pendant le traitement : " + error.message);
      playSound("error");
    } else {
      setMessage(
        accept
          ? "Échange accepté ! Les cartes ont été transférées."
          : "Proposition refusée."
      );

      playSound(accept ? "success" : "click");

      await Promise.all([
        fetchTradeRequests(),
        fetchMyCollection(),
      ]);
    }

    setTradeBusy(false);
  }

  async function handleAuth(event) {
    event.preventDefault();
    setMessage("");
    setErrorMessage("");

    if (!email.trim() || !password) {
      setErrorMessage("Remplis tous les champs.");
      return;
    }

    // Les inscriptions ne sont possibles que lorsque le site est ouvert.
    // Lorsque le site est fermé, le formulaire sert uniquement à l'admin.
    if (authMode === "signup" && siteOpen && !siteStatusError) {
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
      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (error) {
        setErrorMessage(error.message);
      } else if ((!siteOpen || siteStatusError) && data.user?.id !== ADMIN_ID) {
        // En mode maintenance, même une connexion valide est refusée
        // à tous les comptes sauf celui de l'administrateur.
        await supabase.auth.signOut();
        setErrorMessage(
          "PACK CLUB est fermé. Seul l'administrateur peut se connecter pour le moment."
        );
        setPassword("");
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
      setSelectedCard(null);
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

    playSound("pack");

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

      playSound("error");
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

      const rarestCard = [...revealedCards].sort(
        (a, b) =>
          (RARITY_ORDER[rarityClass(b.rarity)] || 0) -
          (RARITY_ORDER[rarityClass(a.rarity)] || 0)
      )[0];

      playSound("reveal", rarestCard?.rarity);
      await fetchMyCollection();
    }, 1600);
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

  async function searchAdminPlayers(event) {
    event?.preventDefault();

    if (!adminPlayerSearch.trim()) {
      setErrorMessage("Entre un pseudo pour rechercher un joueur.");
      return;
    }

    setAdminPlayerLoading(true);
    setAdminPlayerResults([]);
    setErrorMessage("");
    setMessage("");

    const { data, error } = await supabase.rpc("search_trade_players", {
      p_query: adminPlayerSearch.trim(),
    });

    if (error) {
      setErrorMessage("Erreur de recherche des joueurs : " + error.message);
      setAdminPlayerLoading(false);
      return;
    }

    const playersWithStatus = await Promise.all(
      (data || []).map(async (player) => {
        const { data: banned, error: banError } = await supabase.rpc(
          "is_user_banned",
          { p_user_id: player.user_id }
        );

        return {
          ...player,
          is_banned: banError ? false : banned === true,
        };
      })
    );

    setAdminPlayerResults(playersWithStatus);
    if (playersWithStatus.length === 0) {
      setMessage("Aucun joueur trouvé.");
    }

    setAdminPlayerLoading(false);
  }

  async function toggleSiteStatus() {
    if (!isAdmin || siteStatusBusy) return;

    const nextStatus = siteStatusError ? true : !siteOpen;
    const action = nextStatus ? "ouvrir" : "fermer";

    if (
      !window.confirm(
        `Veux-tu vraiment ${action} PACK CLUB pour tous les joueurs ?`
      )
    ) {
      return;
    }

    setSiteStatusBusy(true);
    setErrorMessage("");
    setMessage("");

    const { data, error } = await supabase.rpc("set_site_status", {
      p_is_open: nextStatus,
    });

    if (error) {
      setSiteStatusError(error.message);
      setErrorMessage("Impossible de modifier l'accès au site : " + error.message);
    } else {
      const confirmedStatus = typeof data === "boolean" ? data : nextStatus;
      setSiteOpen(confirmedStatus);
      setSiteStatusError("");
      setMessage(
        confirmedStatus
          ? "PACK CLUB est maintenant ouvert à tous les joueurs."
          : "PACK CLUB est maintenant fermé aux autres joueurs."
      );
    }

    setSiteStatusBusy(false);
  }

  async function togglePlayerBan(playerId, shouldBan) {
    const player = adminPlayerResults.find(
      (item) => item.user_id === playerId
    );
    const playerName = player?.username || "ce joueur";
    const action = shouldBan ? "bannir" : "débannir";

    if (!window.confirm(`Veux-tu vraiment ${action} ${playerName} ?`)) {
      return;
    }

    setAdminBanBusy(playerId);
    setErrorMessage("");
    setMessage("");

    const { error } = await supabase.rpc("admin_set_user_ban", {
      p_user_id: playerId,
      p_banned: shouldBan,
    });

    if (error) {
      setErrorMessage("Impossible de modifier le bannissement : " + error.message);
    } else {
      setAdminPlayerResults((current) =>
        current.map((item) =>
          item.user_id === playerId
            ? { ...item, is_banned: shouldBan }
            : item
        )
      );
      setMessage(
        shouldBan
          ? `${playerName} a été banni.`
          : `${playerName} a été débanni.`
      );
    }

    setAdminBanBusy("");
  }

  const displayName =
    user?.user_metadata?.display_name ||
    user?.email?.split("@")[0] ||
    "Joueur";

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

  if (!isAdmin && siteStatusLoading) {
    return (
      <main className="loading-screen">
        <div className="loading-logo">
          PACK<span>CLUB</span>
        </div>
        <p>Vérification de la disponibilité...</p>
      </main>
    );
  }

  if (!isAdmin && (!siteOpen || siteStatusError)) {
    return (
      <main className="maintenance-screen">
        <div className="maintenance-card">
          <div className="maintenance-logo">
            PACK<span>CLUB</span>
          </div>
          <div className="maintenance-indicator">
            <span />
            SITE TEMPORAIREMENT INDISPONIBLE
          </div>
          <h1>ON REVIENT<br /><span>BIENTÔT.</span></h1>
          <p>
            PACK CLUB est momentanément fermé. Réessaie un peu plus tard.
          </p>

          {!user ? (
            <div className="maintenance-admin-login">
              <div className="maintenance-login-heading">ACCÈS ADMINISTRATEUR</div>
              <p>Seul l'administrateur peut se connecter lorsque le site est fermé.</p>
              <form onSubmit={handleAuth}>
                <label>
                  Adresse e-mail
                  <input
                    type="email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    placeholder="Adresse e-mail administrateur"
                    autoComplete="username"
                    required
                  />
                </label>
                <label>
                  Mot de passe
                  <input
                    type="password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    placeholder="Mot de passe"
                    autoComplete="current-password"
                    required
                  />
                </label>
                {(message || errorMessage) && (
                  <div className={`maintenance-auth-message ${errorMessage ? "is-error" : ""}`}>
                    {errorMessage || message}
                  </div>
                )}
                <button className="primary-button maintenance-login-button" type="submit">
                  SE CONNECTER EN ADMINISTRATEUR
                </button>
              </form>
            </div>
          ) : (
            <div className="maintenance-admin-login">
              <div className="maintenance-login-heading">ACCÈS RESTREINT</div>
              <p>Ce compte n'est pas autorisé à accéder au site pendant la maintenance.</p>
              <button className="secondary-button" type="button" onClick={logout}>
                SE DÉCONNECTER
              </button>
            </div>
          )}

          <div className="maintenance-footer">
            <span>PACK CLUB</span>
            <span>COLLECTIONNE. DÉCOUVRE. RECOMMENCE.</span>
          </div>
        </div>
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
          <a href="#catalogue">Catalogue</a>
          <a href="#collection">Collection</a>
          {user && <a href="#echanges">Échanges</a>}
          {isAdmin && <a href="#administration">Admin</a>}
        </nav>

        <div className="header-actions">
          <button
            className={`sound-toggle ${soundEnabled ? "sound-on" : ""}`}
            onClick={() => setSoundEnabled((value) => !value)}
            title={soundEnabled ? "Désactiver les sons" : "Activer les sons"}
            aria-label={soundEnabled ? "Désactiver les sons" : "Activer les sons"}
          >
            {soundEnabled ? "♫ SON ON" : "♫ SON OFF"}
          </button>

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

        {/* NOUVEAU : STATISTIQUES DES CARTES CRÉÉES */}
        <section className="created-cards-section section" id="catalogue">
          <div className="section-heading">
            <div className="eyebrow">LE CATALOGUE PACK CLUB</div>
            <h2>CARTES CRÉÉES</h2>
            <p>
              Toutes les cartes disponibles dans le jeu, classées par rareté.
            </p>
          </div>

          <div className="created-cards-total">
            <strong>{createdCardsTotal}</strong>
            <span>CARTES CRÉÉES AU TOTAL</span>
          </div>

          <div className="rarity-stats-grid">
            {createdCardsByRarity.map((rarity) => (
              <div
                className={`rarity-stat-card rarity-stat-${rarity.key}`}
                key={rarity.key}
              >
                <span>{rarity.label}</span>
                <strong>{rarity.count}</strong>
                <small>
                  {createdCardsTotal > 0
                    ? `${Math.round(
                        (rarity.count / createdCardsTotal) * 100
                      )} % DU CATALOGUE`
                    : "0 % DU CATALOGUE"}
                </small>
              </div>
            ))}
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
                    <Card
                      card={card}
                      isNew={card.isNew}
                      onClick={() => openCardZoom(card)}
                    />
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
                {groupedCards.map((card) => (
                  <Card
                    card={card}
                    key={card.id}
                    small
                    count={card.count}
                    onClick={() => openCardZoom(card)}
                  />
                ))}
              </div>
            </>
          )}
        </section>

        {user && (
          <section className="trades-section section" id="echanges">
            <div className="section-heading">
              <div className="eyebrow">FAIS CIRCULER TES CARTES</div>
              <h2>ÉCHANGES</h2>
              <p>
                Propose tes cartes aux autres joueurs et récupère celles
                qui te manquent.
              </p>
            </div>

            <div className="trade-create-panel">
              <div className="trade-panel-heading">
                <span className="trade-icon">⇄</span>
                <div>
                  <h3>PROPOSER UN ÉCHANGE</h3>
                  <p>Choisis un joueur et les deux cartes à échanger.</p>
                </div>
              </div>

              <form className="trade-search-form" onSubmit={searchPlayers}>
                <input
                  type="text"
                  value={playerSearch}
                  onChange={(event) => setPlayerSearch(event.target.value)}
                  placeholder="Rechercher un joueur par son pseudo..."
                />
                <button
                  className="primary-button"
                  type="submit"
                  disabled={searchingPlayers}
                >
                  {searchingPlayers ? "RECHERCHE..." : "RECHERCHER"}
                </button>
              </form>

              {playerResults.length > 0 && (
                <div className="trade-player-results">
                  <div className="trade-subheading">JOUEURS TROUVÉS</div>

                  {playerResults.map((player) => (
                    <button
                      className={`trade-player-result ${
                        selectedPlayer?.user_id === player.user_id
                          ? "selected"
                          : ""
                      }`}
                      key={player.user_id}
                      onClick={() => selectTradePlayer(player)}
                      type="button"
                    >
                      <span className="trade-player-avatar">
                        {(player.username || "?").charAt(0).toUpperCase()}
                      </span>
                      <span>{player.username}</span>
                      <strong>
                        {selectedPlayer?.user_id === player.user_id
                          ? "SÉLECTIONNÉ"
                          : "CHOISIR"}
                      </strong>
                    </button>
                  ))}
                </div>
              )}

              {selectedPlayer && (
                <div className="trade-builder">
                  <div className="trade-selected-player">
                    <span>ÉCHANGE AVEC</span>
                    <strong>{selectedPlayer.username}</strong>
                  </div>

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
                        </div>

                        <div className="trade-request-actions">
                          <button
                            className="trade-accept"
                            disabled={tradeBusy}
                            onClick={() => respondToTrade(trade, true)}
                          >
                            ACCEPTER
                          </button>
                          <button
                            className="trade-reject"
                            disabled={tradeBusy}
                            onClick={() => respondToTrade(trade, false)}
                          >
                            REFUSER
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="trade-list-panel">
                <div className="trade-list-heading">
                  <h3>DEMANDES ENVOYÉES</h3>
                  <span>{outgoingTrades.length}</span>
                </div>

                {tradeLoading ? (
                  <p className="subtle-text">Chargement...</p>
                ) : outgoingTrades.length === 0 ? (
                  <p className="trade-empty-message">
                    Tu n'as envoyé aucune demande en attente.
                  </p>
                ) : (
                  <div className="trade-request-list">
                    {outgoingTrades.map((trade) => (
                      <div className="trade-request" key={trade.id}>
                        <div className="trade-request-top">
                          <strong>{trade.receiver_name}</strong>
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
                        </div>

                        <p className="trade-waiting">
                          En attente de réponse du joueur.
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="trade-history-panel">
              <div className="trade-list-heading">
                <h3>HISTORIQUE DES ÉCHANGES</h3>
                <span>{tradeHistory.length}</span>
              </div>

              {tradeHistory.length === 0 ? (
                <p className="trade-empty-message">
                  Aucun échange terminé pour le moment.
                </p>
              ) : (
                <div className="trade-history-list">
                  {tradeHistory.map((trade) => {
                    const isSender = trade.sender_id === user.id;
                    const otherPlayer = isSender
                      ? trade.receiver_name
                      : trade.sender_name;

                    return (
                      <div className="trade-history-row" key={trade.id}>
                        <div>
                          <strong>{otherPlayer}</strong>
                          <span>
                            {trade.status === "accepted"
                              ? "Échange accepté"
                              : "Proposition refusée"}
                          </span>
                        </div>

                        <span
                          className={`trade-status ${
                            trade.status === "accepted"
                              ? "accepted"
                              : "rejected"
                          }`}
                        >
                          {trade.status === "accepted"
                            ? "ACCEPTÉ"
                            : "REFUSÉ"}
                        </span>
                      </div>
                    );
                  })}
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

            <div className={`site-control-panel ${siteOpen ? "site-is-open" : "site-is-closed"}`}>
              <div className="site-control-copy">
                <span className="site-control-label">ÉTAT DU SITE</span>
                <strong>
                  {siteStatusError
                    ? "STATUT NON VÉRIFIÉ"
                    : siteOpen
                    ? "PACK CLUB EST OUVERT"
                    : "PACK CLUB EST FERMÉ"}
                </strong>
                <p>
                  {siteStatusError
                    ? "Impossible de récupérer le statut. Tu peux tenter de forcer l'ouverture."
                    : siteOpen
                    ? "Tous les joueurs peuvent accéder au jeu."
                    : "Les autres joueurs voient uniquement l'écran de maintenance."}
                </p>
                {siteStatusError && (
                  <small className="site-control-error">{siteStatusError}</small>
                )}
              </div>
              <button
                className={`site-toggle-button ${siteOpen && !siteStatusError ? "site-close-button" : "site-open-button"}`}
                type="button"
                onClick={toggleSiteStatus}
                disabled={siteStatusBusy}
              >
                {siteStatusBusy
                  ? "MODIFICATION..."
                  : siteStatusError
                  ? "FORCER L'OUVERTURE"
                  : siteOpen
                  ? "FERMER LE SITE"
                  : "OUVRIR LE SITE"}
              </button>
            </div>

            <div className="admin-player-management">
              <h3>GESTION DES JOUEURS</h3>
              <p>Recherche un joueur pour consulter son statut ou le bannir.</p>

              <form className="trade-search-form" onSubmit={searchAdminPlayers}>
                <input
                  type="text"
                  value={adminPlayerSearch}
                  onChange={(event) => setAdminPlayerSearch(event.target.value)}
                  placeholder="Rechercher un joueur par son pseudo..."
                />
                <button
                  className="primary-button"
                  type="submit"
                  disabled={adminPlayerLoading}
                >
                  {adminPlayerLoading ? "RECHERCHE..." : "RECHERCHER"}
                </button>
              </form>

              {adminPlayerResults.length > 0 && (
                <div className="admin-player-list">
                  {adminPlayerResults.map((player) => (
                    <div className="admin-card-row" key={player.user_id}>
                      <div>
                        <strong>{player.username || "Joueur sans pseudo"}</strong>
                        <span>{player.is_banned ? "COMPTE BANNI" : "COMPTE ACTIF"}</span>
                      </div>
                      {player.is_banned ? (
                        <button
                          className="secondary-button"
                          type="button"
                          disabled={adminBanBusy === player.user_id}
                          onClick={() => togglePlayerBan(player.user_id, false)}
                        >
                          {adminBanBusy === player.user_id ? "..." : "DÉBANNIR"}
                        </button>
                      ) : (
                        <button
                          className="delete-button"
                          type="button"
                          disabled={adminBanBusy === player.user_id}
                          onClick={() => togglePlayerBan(player.user_id, true)}
                        >
                          {adminBanBusy === player.user_id ? "..." : "BANNIR"}
                        </button>
                      )}
                    </div>
                  ))}
                </div>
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
