// chat.js — COMA AI Frontend (Final Version)
// Pastikan URL di bawah ini nanti diganti dengan URL Cloudflare Worker Anda

const WORKER_URL = 'https://coma-ai.dhafinponcol.workers.dev/api/chat';

let currentConversationId = localStorage.getItem('coma_conv_id') || null;
let isStreaming = false;
let abortController = null;

// --- 1. Ambil Token (Sesuaikan dengan sistem auth COMA BANK Anda) ---
async function getAuthToken() {
  // Jika Anda pakai Supabase:
  if (window.supabase) {
    const { data } = await window.supabase.auth.getSession();
    return data?.session?.access_token || '';
  }
  // Fallback sementara untuk testing UI (jika belum ada auth)
  return localStorage.getItem('coma_access_token') || 'dummy-token-untuk-testing';
}

// --- 2. Render Pesan ke Layar ---
function appendMessage(role, text) {
  const list = document.getElementById('aiMessages');
  if (!list) return null;
  const bubble = document.createElement('div');
  bubble.className = `ai-msg ai-msg-${role}`;
  bubble.textContent = text;
  list.appendChild(bubble);
  list.scrollTop = list.scrollHeight; // Auto scroll ke bawah
  return bubble;
}

// --- 3. Kirim Pesan ke Worker ---
async function sendMessage(text) {
  if (isStreaming || !text.trim()) return;
  
  isStreaming = true;
  abortController = new AbortController();

  const input = document.getElementById('aiInput');
  const sendBtn = document.getElementById('aiSend');
  const stopBtn = document.getElementById('aiStop');

  // Reset UI
  if (input) input.value = '';
  if (sendBtn) sendBtn.classList.add('hidden');
  if (stopBtn) stopBtn.classList.remove('hidden');

  // Tampilkan pesan user & loading AI
  appendMessage('user', text);
  const aiBubble = appendMessage('assistant', '...');

  try {
    const token = await getAuthToken();
    
    const res = await fetch(WORKER_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
      },
      body: JSON.stringify({ conversationId: currentConversationId, message: text }),
      signal: abortController.signal,
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || `Gagal terhubung ke server (HTTP ${res.status})`);
    }

    // Simpan conversationId jika ini chat baru
    const newConvId = res.headers.get('X-Conversation-Id');
    if (newConvId && newConvId !== currentConversationId) {
      currentConversationId = newConvId;
      localStorage.setItem('coma_conv_id', newConvId);
    }

    // --- Proses Stream (SSE) ---
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buf = '';
    let acc = '';
    if (aiBubble) aiBubble.textContent = ''; // Hapus teks '...'

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      
      buf += decoder.decode(value, { stream: true });
      const lines = buf.split('\n');
      buf = lines.pop() || '';
      
      for (const line of lines) {
        if (!line.startsWith('data: ')) continue;
        const data = line.slice(6).trim();
        if (data === '[DONE]') continue;
        try {
          const j = JSON.parse(data);
          const delta = j.choices?.[0]?.delta?.content;
          if (delta) {
            acc += delta;
            if (aiBubble) {
              aiBubble.textContent = acc;
              const list = document.getElementById('aiMessages');
              if (list) list.scrollTop = list.scrollHeight;
            }
          }
        } catch { /* Abaikan chunk yang belum lengkap */ }
      }
    }
    
    if (aiBubble && !acc) aiBubble.textContent = '(Tidak ada balasan)';
    
  } catch (e) {
    if (e.name === 'AbortError') {
      if (aiBubble) aiBubble.textContent = '(Dihentikan)';
    } else {
      if (aiBubble) aiBubble.textContent = `⚠️ Error: ${e.message}`;
    }
  } finally {
    // Kembalikan UI ke keadaan normal
    isStreaming = false;
    abortController = null;
    if (sendBtn) sendBtn.classList.remove('hidden');
    if (stopBtn) stopBtn.classList.add('hidden');
  }
}

// --- 4. Inisialisasi UI ---
function initComaAI() {
  const form = document.getElementById('aiForm');
  const input = document.getElementById('aiInput');
  const stopBtn = document.getElementById('aiStop');
  const clearBtn = document.getElementById('btnClearAI');
  
  if (!form || !input) return;

  // Event kirim pesan
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    sendMessage(input.value);
  });

  // Event tombol Stop
  if (stopBtn) {
    stopBtn.addEventListener('click', () => {
      abortController?.abort();
    });
  }

  // Event tombol Hapus Riwayat
  if (clearBtn) {
    clearBtn.addEventListener('click', () => {
      if(confirm('Hapus riwayat percakapan ini?')) {
        localStorage.removeItem('coma_conv_id');
        const list = document.getElementById('aiMessages');
        if (list) list.innerHTML = '<div class="ai-msg ai-msg-assistant">Halo! Saya COMA AI. Ada yang bisa saya bantu?</div>';
        currentConversationId = null;
      }
    });
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initComaAI);
} else {
  initComaAI();
}