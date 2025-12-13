const express = require('express');
const puppeteer = require('puppeteer');

const app = express();
app.use(express.json());

app.get('/health', (req, res) => {
  res.json({ status: 'ok' });
});

app.post('/check-availability', async (req, res) => {
  const { reservation_date, reservation_time, person_number } = req.body;

  if (!reservation_date || !reservation_time || !person_number) {
    return res.status(400).json({
      success: false,
      error: 'Missing fields'
    });
  }

  const [year, month, day] = reservation_date.split('-');
  let browser;
  
  try {
    browser = await puppeteer.launch({
      headless: true,
      executablePath: '/usr/bin/chromium-browser',
      args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage', '--disable-gpu']
    });

    const page = await browser.newPage();
    await page.goto('https://www.google.com/maps/reserve/v/dine/c/G7ts_p3TNyk', {
      waitUntil: 'networkidle2',
      timeout: 30000
    });
    await page.waitForTimeout(3000);

    try {
      const acceptButton = await page.$('button[aria-label*="Accept"]');
      if (acceptButton) {
        await acceptButton.click();
        await page.waitForTimeout(1000);
      }
    } catch (e) {}

    await page.waitForTimeout(2000);
    try {
      await page.select('select', person_number.toString());
      await page.waitForTimeout(1000);
    } catch (e) {}

    await page.waitForTimeout(2000);
    try {
      await page.click('button[aria-label*="Date"]');
      await page.waitForTimeout(1000);
    } catch (e) {}

    try {
      const daySelector = 'button:has-text("' + parseInt(day) + '")';
      await page.click(daySelector);
      await page.waitForTimeout(2000);
    } catch (e) {}

    await page.waitForTimeout(2000);
    const timeSlots = await page.$$('button');
    
    let available = false;
    let availableSlots = [];
    
    for (const slot of timeSlots) {
      try {
        const text = await page.evaluate(el => el.textContent, slot);
        const isDisabled = await page.evaluate(el => el.disabled, slot);
        
        if (!isDisabled && text && text.match(/\d{2}:\d{2}/)) {
          availableSlots.push(text.trim());
          if (text.includes(reservation_time)) {
            available = true;
          }
        }
      } catch (e) {
        continue;
      }
    }

    await browser.close();

    res.json({
      success: true,
      available: available || availableSlots.length > 0,
      requestedTime: reservation_time,
      exactTimeAvailable: available,
      availableSlots: availableSlots,
      date: reservation_date,
      persons: person_number
    });

  } catch (error) {
    if (browser) await browser.close();
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

const PORT = 3001;
app.listen(PORT, '0.0.0.0', () => {
  console.log(`Running on port ${PORT}`);
});

