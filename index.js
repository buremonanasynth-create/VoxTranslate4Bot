require('dotenv').config();
const { Telegraf } = require('telegraf');
const axios = require('axios');
const fs = require('fs');
const path = require('path');
const ffmpeg = require('fluent-ffmpeg');
const express = require('express');

// --- Environment Variables ---
const BOT_TOKEN = process.env.BOT_TOKEN;
const ELEVENLABS_API_KEY = process.env.ELEVENLABS_API_KEY;
// Railway provides the public domain in this variable
const WEBHOOK_DOMAIN = process.env.RAILWAY_PUBLIC_DOMAIN; 

if (!BOT_TOKEN || !ELEVENLABS_API_KEY) {
  console.error('ERROR: Missing BOT_TOKEN or ELEVENLABS_API_KEY in environment variables.');
  process.exit(1);
}

const bot = new Telegraf(BOT_TOKEN);
const app = express();
app.use(express.json());

// Welcome Message
const WELCOME_MESSAGE = `👋 Welcome to VoxTranslateBot!

Turn your English text into natural-sounding female voice messages in seconds.

Simply send me any English text, and I will convert it into a clear female voice message for you.

✨ Features:
• Natural female English voice
• Fast voice generation
• Clear audio quality
• Simple and easy to use

🚀 Send your text below to get started!`;

// Start command
bot.start((ctx) => {
  return ctx.reply(WELCOME_MESSAGE);
});

// Handle text messages (Voice Generation)
bot.on('text', async (ctx) => {
  const userText = ctx.message.text.trim();

  if (!userText) {
    return ctx.reply('Please send some English text for me to convert.');
  }

  if (userText.length > 500) {
    return ctx.reply('Your text is too long. Please send a shorter message (under 500 characters).');
  }

  const processingMsg = await ctx.reply('⏳ Converting your text into a female voice...');

  const tempMp3 = path.join(__dirname, `temp_${Date.now()}.mp3`);
  const tempOgg = path.join(__dirname, `temp_${Date.now()}.ogg`);

  try {
    const response = await axios({
      method: 'post',
      url: 'https://api.elevenlabs.io/v1/text-to-speech/21m00Tcm4TlvDq8ikWAM',
      headers: {
        'Accept': 'audio/mpeg',
        'xi-api-key': ELEVENLABS_API_KEY,
        'Content-Type': 'application/json',
      },
      data: {
        text: userText,
        model_id: 'eleven_monolingual_v1',
        voice_settings: { stability: 0.5, similarity_boost: 0.5 },
      },
      responseType: 'stream',
    });

    const writer = fs.createWriteStream(tempMp3);
    response.data.pipe(writer);

    await new Promise((resolve, reject) => {
      writer.on('finish', resolve);
      writer.on('error', reject);
    });

    await new Promise((resolve, reject) => {
      ffmpeg(tempMp3)
        .audioCodec('libopus')
        .format('ogg')
        .audioBitrate('48k')
        .audioChannels(1)
        .audioFrequency(48000)
        .on('end', resolve)
        .on('error', reject)
        .save(tempOgg);
    });

    await ctx.replyWithVoice({ source: tempOgg });

  } catch (error) {
    console.error('Error during generation:', error.message);
    await ctx.reply('Sorry, I could not generate the voice right now. Please try again later.');
  } finally {
    if (fs.existsSync(tempMp3)) fs.unlinkSync(tempMp3);
    if (fs.existsSync(tempOgg)) fs.unlinkSync(tempOgg);
  }
});

// --- WEBHOOK SETUP ---
// Create the Express route that Telegram will send updates to
app.use(bot.webhookCallback('/webhook'));

// Start the Express server on the port Railway provides
const PORT = process.env.PORT || 3000;
app.listen(PORT, '0.0.0.0', async () => {
  console.log(`Webhook server is listening on port ${PORT}`);
  
  if (!WEBHOOK_DOMAIN) {
    console.error("ERROR: RAILWAY_PUBLIC_DOMAIN is not set. Cannot set webhook.");
    return;
  }
  
  const webhookUrl = `https://${WEBHOOK_DOMAIN}/webhook`;
  try {
    await bot.telegram.setWebhook(webhookUrl);
    console.log(`Webhook set successfully to: ${webhookUrl}`);
    console.log("VoxTranslateBot is running in webhook mode!");
  } catch (err) {
    console.error("Failed to set webhook:", err.message);
  }
});
