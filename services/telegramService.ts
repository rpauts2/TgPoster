/**
 * Converts a base64 data URL to a Blob for uploading.
 * Returns null if conversion fails.
 */
const base64ToBlob = (base64: string): Blob | null => {
  try {
    const arr = base64.split(',');
    if (arr.length < 2) return null;
    
    const mimeMatch = arr[0].match(/:(.*?);/);
    const mime = mimeMatch ? mimeMatch[1] : 'image/png';
    const bstr = atob(arr[1]);
    let n = bstr.length;
    const u8arr = new Uint8Array(n);
    while (n--) {
      u8arr[n] = bstr.charCodeAt(n);
    }
    return new Blob([u8arr], { type: mime });
  } catch (e) {
    console.error("Blob conversion failed", e);
    return null;
  }
};

/**
 * Fetches the last ~15 text messages from a public Telegram channel using a web scraper proxy.
 * Returns an array of strings so they can be displayed in the UI.
 * @param username The public username (e.g. "durov", no @ needed)
 */
export const fetchChannelHistory = async (username: string): Promise<string[]> => {
  if (!username) return [];
  
  // Clean username (remove @ or t.me/)
  const cleanName = username.replace('@', '').replace('t.me/', '').split('/')[0];
  if (!cleanName) return [];

  // Use a CORS proxy to fetch the public t.me/s/ page
  // Add timestamp to prevent caching
  const proxyUrl = `https://api.allorigins.win/raw?url=${encodeURIComponent(`https://t.me/s/${cleanName}`)}&timestamp=${new Date().getTime()}`;
  
  try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 10000); // 10s timeout for history

      const response = await fetch(proxyUrl, { signal: controller.signal });
      clearTimeout(timeoutId);

      if (!response.ok) throw new Error('Network response was not ok');
      const htmlText = await response.text();
      
      // Parse HTML
      const parser = new DOMParser();
      const doc = parser.parseFromString(htmlText, 'text/html');
      
      // Extract message texts (class usually 'tgme_widget_message_text')
      const nodes = doc.querySelectorAll('.tgme_widget_message_text');
      const history = Array.from(nodes)
          .slice(-15) // Get last 15
          .map(node => (node as HTMLElement).innerText)
          .filter(text => text && text.length > 20); // Filter out very short msgs or empty
      
      return history;
  } catch (error) {
      console.warn("History fetch failed:", error);
      return [];
  }
};

/**
 * Sends content to the real Telegram channel using specific credentials.
 */
export const publishToTelegram = async (
  botToken: string, 
  chatId: string, 
  content: string, 
  imageUrl?: string
): Promise<boolean> => {
  if (!botToken || !chatId) {
    console.error("Missing credentials for Telegram publish");
    return false;
  }

  // Validate token format roughly (12345:AAF...)
  if (!botToken.includes(':')) {
     console.error("Invalid Bot Token format");
     return false;
  }

  const BASE_URL = `https://api.telegram.org/bot${botToken}`;

  try {
    const formData = new FormData();
    formData.append('chat_id', chatId);
    formData.append('parse_mode', 'Markdown');

    let endpoint = '/sendMessage';
    
    // Handle Image
    if (imageUrl) {
      const imageBlob = base64ToBlob(imageUrl);
      if (imageBlob) {
        endpoint = '/sendPhoto';
        formData.append('photo', imageBlob, 'image.png');
        formData.append('caption', content);
      } else {
        console.warn("Image conversion failed, sending text only.");
        formData.append('text', content);
      }
    } else {
      formData.append('text', content);
    }

    // --- TIMEOUT CONTROLLER ---
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 30000); // 30s Hard Timeout

    // Try POST with no-cors (Standard method)
    try {
        await fetch(`${BASE_URL}${endpoint}`, {
          method: 'POST',
          mode: 'no-cors', 
          body: formData,
          signal: controller.signal
        });
        clearTimeout(timeoutId);
        return true;
    } catch (postError: any) {
        clearTimeout(timeoutId);
        
        if (postError.name === 'AbortError') {
             console.error("Telegram Request Timed Out (30s)");
             return false;
        }

        console.warn("Standard POST failed (Network/Block?), attempting fallback to GET if possible...", postError);
        
        // Fallback: If it's a text-only message, we can try a GET request which is sometimes less restricted
        if (endpoint === '/sendMessage') {
             // GET fallback also gets a timeout
             const fallbackController = new AbortController();
             const fallbackTimeout = setTimeout(() => fallbackController.abort(), 15000);
             
             try {
                 const getUrl = `${BASE_URL}/sendMessage?chat_id=${encodeURIComponent(chatId)}&text=${encodeURIComponent(content)}&parse_mode=Markdown`;
                 await fetch(getUrl, {
                     method: 'GET',
                     mode: 'no-cors',
                     signal: fallbackController.signal
                 });
                 clearTimeout(fallbackTimeout);
                 return true;
             } catch (fallbackError) {
                 clearTimeout(fallbackTimeout);
                 throw fallbackError;
             }
        }
        
        // If image failed, we can't fallback to GET easily.
        throw postError;
    }

  } catch (error) {
    console.error("Telegram Publish Error:", error);
    return false;
  }
};