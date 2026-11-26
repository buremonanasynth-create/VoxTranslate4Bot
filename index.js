require('dotenv').config();
const { Telegraf } = require('telegraf');
const axios = require('axios');
const fs = require('fs');
const path = require('path');
const ffmpeg = require('fluent-ffmpeg');

// --- Environment Variables ---
const BOT_TOKEN = process.env.BOT_TOKEN;
const ELEVENLABS_API_KEY = process.env.ELEVENLABS_API_KEY;

if (!BOT_TOKEN || !ELEVENLABS_API_KEY) {
  console.error('ERROR: Missing BOT_TOKEN or ELEVENLABS_API_KEY in environment variables.');
  process.exit(1);
}

const bot = new Telegraf(BOT_TOKEN);

// Welcome Message (Exact text as requested)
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
  // This sends the welcome message. It does not delete anything.
  return ctx.reply(WELCOME_MESSAGE);
});

// Handle text messages (Voice Generation)
bot.on('text', async (ctx) => {
  const userText = ctx.message.text.trim();

  // 1. Handle Empty Messages
  if (!userText) {
    return ctx.reply('Please send some English text for me to convert.');
  }

  // 2. Handle Long Text (Limit to 500 characters for free tier safety)
  if (userText.length > 500) {
    return ctx.reply('Your text is too long. Please send a shorter message (under 500 characters).');
  }

  // 3. Send the Processing Message (Do not delete)
  const processingMsg = await ctx.reply('⏳ Converting your text into a female voice...');

  const tempMp3 = path.join(__dirname, `temp_${Date.now()}.mp3`);
  const tempOgg = path.join(__dirname, `temp_${Date.now()}.ogg`);

  try {
    // 4. Call ElevenLabs API
    // Voice ID '21m00Tcm4TlvDq8ikWAM' is "Rachel", a natural female English voice.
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
        model_id: 'eleven_monolingual_v1', // English-only model
        voice_settings: {
          stability: 0.5,
          similarity_boost: 0.5,
        },
      },
      responseType: 'stream',
    });

    // Save the MP3 stream to a file
    const writer = fs.createWriteStream(tempMp3);
    response.data.pipe(writer);

    await new Promise((resolve, reject) => {
      writer.on('finish', resolve);
      writer.on('error', reject);
    });

    // 5. Convert MP3 to OGG/Opus (Telegram Voice Format)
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

    // 6. Send as Telegram Voice Message
    await ctx.replyWithVoice({ source: tempOgg });

  } catch (error) {
    console.error('Error during generation:', error.message);
    // Simple user-facing error
    await ctx.reply('Sorry, I could not generate the voice right now. Please try again later.');
  } finally {
    // Cleanup temporary files
    if (fs.existsSync(tempMp3)) fs.unlinkSync(tempMp3);
    if (fs.existsSync(tempOgg)) fs.unlinkSync(tempOgg);
  }
});

// Launch the bot
bot.launch().then(() => {
  console.log('VoxTranslateBot is running...');
}).catch((err) => {
  console.error('Failed to launch bot:', err);
});

// Enable graceful stop
process.once('SIGINT', () => bot.stop('SIGINT'));
process.once('SIGTERM', () => bot.stop('SIGTERM'));
