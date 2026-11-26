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

const WELCOME_MESSAGE = `👋 Welcome to VoxTranslateBot!

Turn your English text into natural-sounding female voice messages in seconds.

Simply send me any English text, and I will convert it into a clear female voice message for you.

✨ Features:
• Natural female English voice
• Fast voice generation
• Clear audio quality
• Simple and easy to use

🚀 Send your text below to get started!`;

bot.start((ctx) => {
  return ctx.reply(WELCOME_MESSAGE);
});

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

// Launch the bot (Polling Mode - No Domain Needed)
bot.launch().then(() => {
  console.log('VoxTranslateBot is running...');
}).catch((err) => {
  console.error('Failed to launch bot:', err);
});

process.once('SIGINT', () => bot.stop('SIGINT'));
process.once('SIGTERM', () => bot.stop('SIGTERM'));
