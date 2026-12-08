/**
 * COMA AI - Cloudflare Worker (Backend)
 * 
 * JANGAN taruh API Key di file ini secara langsung!
 * Kita akan mengaturnya lewat Environment Variables (Secrets) di Cloudflare.
 */

export default {
  async fetch(request, env) {
    // 1. Pengaturan CORS (Agar frontend bisa akses)
    const corsHeaders = {
      'Access-Control-Allow-Origin': '*', // Di produksi, ganti '*' dengan domain Anda (misal: 'https://coma.bank')
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    };

    // Tangani preflight request (wajib untuk browser)
    if (request.method === 'OPTIONS') {
      return new Response(null, { headers: corsHeaders });
    }

    // Hanya izinkan metode POST
    if (request.method !== 'POST') {
      return new Response(JSON.stringify({ error: 'Method not allowed' }), { 
        status: 405, headers: { ...corsHeaders, 'Content-Type': 'application/json' } 
      });
    }

    try {
      const url = new URL(request.url);
      
      // Endpoint utama kita
      if (url.pathname !== '/api/chat') {
        return new Response('Not Found', { status: 404, headers: corsHeaders });
      }

      // 2. Validasi Request
      const body = await request.json().catch(() => null);
      const userMessage = body?.message?.trim();
      const conversationId = body?.conversationId; // Bisa null jika chat baru

      if (!userMessage) {
        return new Response(JSON.stringify({ error: 'Pesan tidak boleh kosong' }), { 
          status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } 
        });
      }

      // 3. System Prompt (Kepribadian COMA AI)
      const SYSTEM_PROMPT = `Kamu adalah COMA AI, asisten AI general-purpose yang cerdas, empatik, dan akurat.
Kamu mampu menjawab pertanyaan dari berbagai bidang (teknologi, sains, ekonomi, kesehatan, dll).
ATURAN UTAMA:
1. Jangan pernah mengarang fakta atau sumber. Jika tidak tahu, katakan tidak tahu.
2. Selalu jaga nada bicara yang sopan, hangat, dan menyesuaikan emosi pengguna.
3. Jawab dengan jelas dan langsung ke intinya. Gunakan bahasa yang natural.
4. Jika ditanya tentang perbankan, ingatkan bahwa COMA BANK hanyalah simulasi virtual.
5. Jangan pernah mengaku sebagai manusia. Kamu adalah AI.`;

      // 4. Siapkan Payload untuk AI Provider
      // Sesuaikan model dengan yang Anda gunakan (OpenAI, Groq, DeepSeek, dll)
      const messages = [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: userMessage }
      ];

      // Tembak ke API Provider (Contoh di bawah pakai format OpenAI/Groq/DeepSeek)
      // Pastikan env.AI_BASE_URL dan env.AI_API_KEY sudah diisi di Cloudflare nanti
      const aiResponse = await fetch(`${env.AI_BASE_URL}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${env.AI_API_KEY}`
        },
        body: JSON.stringify({
          model: env.AI_MODEL || 'gpt-3.5-turbo', // Ganti dengan model favorit Anda
          messages: messages,
          stream: true, // Wajib true untuk efek mengetik (streaming)
          temperature: 0.7,
          max_tokens: 2048
        })
      });

      if (!aiResponse.ok) {
        const errText = await aiResponse.text();
        throw new Error(`Provider Error: ${aiResponse.status} - ${errText}`);
      }

      // 5. Kembalikan Response dalam bentuk Stream (SSE) ke Frontend
      // Buat conversationId baru jika belum ada (untuk simulasi riwayat)
      const newConvId = conversationId || crypto.randomUUID();

      return new Response(aiResponse.body, {
        headers: {
          ...corsHeaders,
          'Content-Type': 'text/event-stream',
          'Cache-Control': 'no-cache',
          'Connection': 'keep-alive',
          'X-Conversation-Id': newConvId // Frontend akan membaca ini
        }
      });

    } catch (error) {
      // Penanganan Error
      return new Response(JSON.stringify({ error: error.message }), { 
        status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } 
      });
    }
  }
};