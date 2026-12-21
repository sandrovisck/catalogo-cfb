// ==================== CONFIGURAÇÃO ====================
const PASSWORD = "St1@le02LuH";  // Mude esta senha!
const DATA_FILE = "videos.json";

const firebaseConfig = {
  apiKey: "AIzaSyCGWhXWNY3aRArq3tq5y_aTsYA29WnALaA",
  authDomain: "catalogo-cfb.firebaseapp.com",
  databaseURL: "https://catalogo-cfb-default-rtdb.firebaseio.com",
  projectId: "catalogo-cfb",
  storageBucket: "catalogo-cfb.firebasestorage.app",
  messagingSenderId: "732230976510",
  appId: "1:732230976510:web:bd0ab01699b2e8bf7076af"
};

firebase.initializeApp(firebaseConfig);
const db = firebase.database();
// ======================================================

let allVideos = [];
let reeditados = {};
let extractedAt = null;

function checkPassword() {
  const input = document.getElementById("password").value;
  if (input === PASSWORD) {
    document.getElementById("login-screen").style.display = "none";
    document.getElementById("app").style.display = "block";
    sessionStorage.setItem("loggedIn", "true");
    loadData();
  } else {
    document.getElementById("login-error").textContent = "Senha incorreta";
  }
}

function logout() {
  sessionStorage.removeItem("loggedIn");
  location.reload();
}

async function loadData() {
  try {
    // Carrega vídeos
    const res = await fetch(DATA_FILE);
    const data = await res.json();
    allVideos = data.videos || [];
    extractedAt = data.extractedAt || null;

    // Carrega marcações do Firebase
    db.ref("reeditados").on("value", (snapshot) => {
      reeditados = snapshot.val() || {};
      updateStats();
      filterVideos();
      if (document.getElementById("reeditados-view").style.display !== "none") renderReeditados();
    });

    updateStats();
    filterVideos();
    checkSharedVideo();
  } catch (e) {
    alert("Erro ao carregar videos.json. Certifique-se de que o arquivo está na mesma pasta.");
    console.error(e);
  }
}

function updateStats() {
  const total = allVideos.length;
  const reeditadosCount = Object.keys(reeditados).length;
  const percent = total ? Math.round((reeditadosCount / total) * 100) : 0;
  
  let dateStr = "";
  if (extractedAt) {
    const d = new Date(extractedAt);
    dateStr = ` • Atualizado em ${d.toLocaleDateString("pt-BR")} às ${d.toLocaleTimeString("pt-BR", {hour: '2-digit', minute:'2-digit'})}`;
  }

  document.getElementById("stats").innerHTML = `
    ${total} vídeos • ${reeditadosCount} reeditados (${percent}%)${dateStr}
  `;
}

function showView(view) {
  document.getElementById("catalog-view").style.display = view === "catalog" ? "block" : "none";
  document.getElementById("years-view").style.display = view === "years" ? "block" : "none";
  document.getElementById("dashboard-view").style.display = view === "dashboard" ? "block" : "none";
  document.getElementById("reeditados-view").style.display = view === "reeditados" ? "block" : "none";

  document.querySelectorAll("nav button").forEach(b => b.classList.remove("active"));
  document.getElementById("btn-" + view).classList.add("active");

  // Mostra ou esconde os botões de ordenação e filtros de data
  const sortButtons = document.querySelector(".sort-buttons");
  const dateFilters = document.querySelector(".date-filters");
  if (sortButtons) sortButtons.style.display = view === "catalog" ? "flex" : "none";
  if (dateFilters) dateFilters.style.display = view === "catalog" ? "flex" : "none";

  if (view === "dashboard") renderDashboard();
  if (view === "reeditados") renderReeditados();
  if (view === "catalog") filterVideos();
  if (view === "years") renderYears();
}

function clearSearch() {
  document.getElementById("search").value = "";
  document.getElementById("clear-search").style.display = "none";
  filterVideos();
}

function clearDates() {
  document.getElementById("date-from").value = "";
  document.getElementById("date-to").value = "";
  filterVideos();
}

let currentSort = "views-desc";

function setSort(sort) {
  currentSort = sort;
  document.querySelectorAll(".sort-btn").forEach(b => b.classList.remove("active"));
  document.getElementById("sort-" + sort).classList.add("active");
  filterVideos();
}

function filterVideos() {
  const search = document.getElementById("search").value.toLowerCase();
  document.getElementById("clear-search").style.display = search ? "block" : "none";
  
  const sort = currentSort;
  const status = document.getElementById("filter-status").value;
  const dateFrom = document.getElementById("date-from").value;
  const dateTo = document.getElementById("date-to").value;

  let filtered = allVideos.filter(v => {
    const matchSearch = !search || 
      v.title.toLowerCase().includes(search) || 
      (v.description || "").toLowerCase().includes(search);
    const isReeditado = !!reeditados[v.id];
    const matchStatus = status === "all" || 
      (status === "reeditado" && isReeditado) || 
      (status === "not-reeditado" && !isReeditado);

    let matchDate = true;
    if (dateFrom || dateTo) {
      const pub = new Date(v.publishedAt);
      if (dateFrom && pub < new Date(dateFrom)) matchDate = false;
      if (dateTo) {
        const to = new Date(dateTo);
        to.setHours(23,59,59,999);
        if (pub > to) matchDate = false;
      }
    }

    return matchSearch && matchStatus && matchDate;
  });

  let filtered = allVideos.filter(v => {
    const matchSearch = !search || 
      v.title.toLowerCase().includes(search) || 
      (v.description || "").toLowerCase().includes(search);
    const isReeditado = !!reeditados[v.id];
    const matchStatus = status === "all" || 
      (status === "reeditado" && isReeditado) || 
      (status === "not-reeditado" && !isReeditado);
    return matchSearch && matchStatus;
  });

  filtered.sort((a, b) => {
    switch (sort) {
      case "views-desc": return b.viewCount - a.viewCount;
      case "views-asc": return a.viewCount - b.viewCount;
      case "date-desc": return new Date(b.publishedAt) - new Date(a.publishedAt);
      case "date-asc": return new Date(a.publishedAt) - new Date(b.publishedAt);
      case "comments-desc": return b.commentCount - a.commentCount;
      case "likes-desc": return b.likeCount - a.likeCount;
      default: return 0;
    }
  });

  renderGrid(filtered, "catalog-view");
}

function renderGrid(videos, containerId) {
  const container = document.getElementById(containerId);
  if (!videos.length) {
    container.innerHTML = "<p style='padding:2rem;color:#888;'>Nenhum vídeo encontrado.</p>";
    return;
  }

  container.innerHTML = `<div class="grid">${videos.map(v => {
    const isReeditado = !!reeditados[v.id];
    const date = new Date(v.publishedAt).toLocaleDateString("pt-BR");
    return `
      <div class="card" onclick="openModal('${v.id}')">
        <img src="${v.thumbnail}" alt="" loading="lazy" onerror="this.src='https://via.placeholder.com/320x180?text=Sem+capa'">
        <div class="card-body">
          <div class="card-title">${escapeHtml(v.title)}</div>
          <div class="card-meta">
            ${date} • ${formatDuration(v.duration)} • ${formatNumber(v.viewCount)} views • ${formatNumber(v.commentCount)} comentários
          </div>
          <div class="card-actions" onclick="event.stopPropagation()">
            <a href="${v.url}" target="_blank">Assistir</a>
            <button onclick="shareVideo('${v.id}')" title="Copiar link">🔗</button>
            <button onclick="toggleReeditado('${v.id}')" class="${isReeditado ? 'reeditado' : ''}">
              ${isReeditado ? '✓ Reeditado' : 'Marcar'}
            </button>
          </div>
        </div>
      </div>
    `;
  }).join("")}</div>`;
}

function openModal(id) {
  const v = allVideos.find(x => x.id === id);
  if (!v) return;

  const isReeditado = !!reeditados[v.id];
  const year = new Date(v.publishedAt).getFullYear();
  const date = new Date(v.publishedAt).toLocaleDateString("pt-BR");
  const nearby = getNearbyVideos(v, 3); // ±3 dias

  document.getElementById("modal-body").innerHTML = `
    <img class="modal-img" src="${v.thumbnail}" alt="">
    <div class="modal-info">
      <h2>${escapeHtml(v.title)}</h2>
      <div class="modal-meta">
        <span>📅 ${date} (${year})</span>
        <span>⏱️ ${formatDuration(v.duration)}</span>
        <span>👁️ ${formatNumber(v.viewCount)} views</span>
        <span>💬 ${formatNumber(v.commentCount)} comentários</span>
        <span>👍 ${formatNumber(v.likeCount)} likes</span>
      </div>
      <div class="modal-description">${escapeHtml(v.description || "Sem descrição.")}</div>
      <div class="modal-actions">
        <a href="${v.url}" target="_blank">Assistir no YouTube</a>
        <button onclick="shareVideo('${v.id}')">🔗 Copiar link</button>
        <button onclick="toggleReeditado('${v.id}'); openModal('${v.id}')" class="${isReeditado ? 'reeditado' : ''}">
          ${isReeditado ? '✓ Reeditado' : 'Marcar como Reeditado'}
        </button>
      </div>
      ${nearby.length ? `
      <div class="nearby-section">
        <h3 style="margin-top:1.5rem;font-size:1.1rem;">Vídeos próximos (±3 dias)</h3>
        <div class="nearby-list">
          ${nearby.map(n => {
            const d = new Date(n.publishedAt).toLocaleDateString("pt-BR");
            return `
            <div class="nearby-item" onclick="openModal('${n.id}')">
              <img src="${n.thumbnail}" alt="">
              <div>
                <div style="font-weight:600;font-size:0.9rem;">${escapeHtml(n.title)}</div>
                <div style="font-size:0.8rem;color:#aaa;">${d} • ${formatNumber(n.viewCount)} views</div>
              </div>
            </div>
            `;
          }).join("")}
        </div>
      </div>` : ""}
    </div>
  `;

  document.getElementById("modal").style.display = "flex";
  document.body.style.overflow = "hidden";
}

function getNearbyVideos(video, days = 3) {
  const target = new Date(video.publishedAt);
  const min = new Date(target);
  min.setDate(min.getDate() - days);
  const max = new Date(target);
  max.setDate(max.getDate() + days);

  return allVideos
    .filter(v => {
      if (v.id === video.id) return false;
      const d = new Date(v.publishedAt);
      return d >= min && d <= max;
    })
    .sort((a, b) => new Date(a.publishedAt) - new Date(b.publishedAt))
    .slice(0, 12);
}

function shareVideo(id) {
  const url = new URL(window.location.href);
  url.searchParams.set("v", id);
  navigator.clipboard.writeText(url.toString()).then(() => {
    alert("Link copiado!\n\n" + url.toString());
  }).catch(() => {
    prompt("Copie o link:", url.toString());
  });
}

// Abrir vídeo automaticamente se houver ?v=ID na URL
function checkSharedVideo() {
  const params = new URLSearchParams(window.location.search);
  const vid = params.get("v");
  if (vid && allVideos.length) {
    setTimeout(() => openModal(vid), 300);
  }
}

function closeModal() {
  document.getElementById("modal").style.display = "none";
  document.body.style.overflow = "";
}

// Fechar modal ao clicar fora
document.getElementById("modal")?.addEventListener("click", (e) => {
  if (e.target.id === "modal") closeModal();
});

function toggleReeditado(id) {
  if (reeditados[id]) {
    db.ref("reeditados/" + id).remove();
  } else {
    db.ref("reeditados/" + id).set(true);
  }
}

function renderYears() {
  const byYear = {};
  allVideos.forEach(v => {
    const y = new Date(v.publishedAt).getFullYear();
    if (!byYear[y]) byYear[y] = 0;
    byYear[y]++;
  });

  const years = Object.keys(byYear).sort((a, b) => b - a);

  document.getElementById("years-view").innerHTML = `
    <div style="padding:1.5rem 2rem 0.5rem;">
      <h2>Vídeos por Ano</h2>
      <p style="color:#aaa;margin-top:0.3rem;">Clique em um ano para ver a lista</p>
    </div>
    <div class="years-grid">
      ${years.map(y => `
        <button class="year-btn" onclick="showYear(${y})">
          ${y}
          <span>${byYear[y]} vídeos</span>
        </button>
      `).join("")}
    </div>
  `;
}

function showYear(year) {
  const list = allVideos
    .filter(v => new Date(v.publishedAt).getFullYear() === year)
    .sort((a, b) => new Date(b.publishedAt) - new Date(a.publishedAt));

  document.getElementById("years-view").innerHTML = `
    <div class="year-header">
      <button onclick="renderYears()" style="background:#333;color:white;border:none;padding:0.5rem 1rem;border-radius:6px;cursor:pointer;">← Voltar</button>
      <h2>${year} <span style="color:#aaa;font-size:1rem;font-weight:normal;">(${list.length} vídeos)</span></h2>
    </div>
    <div class="list-view">
      ${list.map(v => {
        const date = new Date(v.publishedAt).toLocaleDateString("pt-BR");
        return `
        <div class="list-item" onclick="openModal('${v.id}')">
          <img src="${v.thumbnail}" alt="">
          <div class="title">${escapeHtml(v.title)}</div>
          <div style="color:#aaa;font-size:0.85rem;white-space:nowrap;text-align:right;">
            ${date}<br>${formatDuration(v.duration)} • ${formatNumber(v.viewCount)} views
          </div>
        </div>
      `}).join("")}
    </div>
  `;
}

function renderDashboard() {
  document.getElementById("dashboard-view").innerHTML = `
    <div style="padding:1rem 2rem; display:flex; gap:0.5rem; flex-wrap:wrap;">
      <button onclick="showDashboardTab('views')" id="dash-views" class="dash-btn active">Top 50 Mais Assistidos</button>
      <button onclick="showDashboardTab('comments')" id="dash-comments" class="dash-btn">Top 50 Mais Comentados</button>
      <button onclick="showDashboardTab('likes')" id="dash-likes" class="dash-btn">Top 50 Mais Curtidos</button>
    </div>
    <div id="dashboard-content"></div>
  `;
  showDashboardTab("views");
}

function showDashboardTab(tab) {
  document.querySelectorAll(".dash-btn").forEach(b => b.classList.remove("active"));
  document.getElementById("dash-" + tab).classList.add("active");

  let list, field, label;
  if (tab === "views") {
    list = [...allVideos].sort((a,b) => b.viewCount - a.viewCount).slice(0, 50);
    field = "viewCount";
    label = "views";
  } else if (tab === "comments") {
    list = [...allVideos].sort((a,b) => b.commentCount - a.commentCount).slice(0, 50);
    field = "commentCount";
    label = "comentários";
  } else {
    list = [...allVideos].sort((a,b) => b.likeCount - a.likeCount).slice(0, 50);
    field = "likeCount";
    label = "likes";
  }

  document.getElementById("dashboard-content").innerHTML = `
    <div class="dashboard-section">
      <div class="rank-list">${renderRankList(list, field, label)}</div>
    </div>
  `;
}

function renderRankList(videos, field, label) {
  return videos.map((v, i) => {
    const date = new Date(v.publishedAt).toLocaleDateString("pt-BR");
    return `
    <div class="rank-item">
      <div class="rank-num">#${i+1}</div>
      <img src="${v.thumbnail}" alt="">
      <div style="flex:1;">
        <div style="font-weight:600;font-size:0.9rem;">${escapeHtml(v.title)}</div>
        <div style="font-size:0.8rem;color:#aaa;">${date} • ${formatDuration(v.duration)} • ${formatNumber(v[field])} ${label}</div>
      </div>
      <a href="${v.url}" target="_blank" style="color:#e50914;font-size:0.85rem;">Assistir</a>
    </div>
  `}).join("");
}

function renderReeditados() {
  const list = allVideos.filter(v => reeditados[v.id]);
  document.getElementById("reeditados-view").innerHTML = `
    <div style="padding:1rem 2rem;">
      <h2>Arquivos CFB (${list.length})</h2>
      <p style="color:#aaa;margin-bottom:1rem;">Vídeos já marcados como reeditados</p>
    </div>
  `;
  renderGrid(list, "reeditados-view");
}

function formatDuration(iso) {
  if (!iso) return "";
  const match = iso.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
  if (!match) return "";
  const h = parseInt(match[1] || 0);
  const m = parseInt(match[2] || 0);
  const s = parseInt(match[3] || 0);
  if (h > 0) return `${h}:${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

function formatNumber(n) {
  if (n >= 1000000) return (n/1000000).toFixed(1) + "M";
  if (n >= 1000) return (n/1000).toFixed(1) + "K";
  return n.toString();
}

function escapeHtml(text) {
  const div = document.createElement("div");
  div.textContent = text;
  return div.innerHTML;
}

// Auto-login se já estiver logado nesta sessão
if (sessionStorage.getItem("loggedIn") === "true") {
  document.getElementById("login-screen").style.display = "none";
  document.getElementById("app").style.display = "block";
  loadData();
}

// Enter na senha
document.getElementById("password")?.addEventListener("keypress", e => {
  if (e.key === "Enter") checkPassword();
});
