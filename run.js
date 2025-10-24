require('dotenv').config();
const { Builder, By, Key, until } = require('selenium-webdriver');
const chrome = require('selenium-webdriver/chrome');
const fs = require('fs');
const axios = require('axios'); // 👈 ĐÃ THÊM: Import axios để gọi API

class UltimateStealthGmail {
    constructor() {
        this.driver = null;
        this.email = process.env.GMAIL_EMAIL;
        this.password = process.env.GMAIL_PASSWORD;
        // 👈 ĐÃ THÊM: Cấu hình Captcha Solver
        this.captchaUrl = process.env.NEXT_CAPTCHA_PROXY_URL;
        this.captchaKey = process.env.NEXT_CAPTCHA_API_KEY;
    }

    async setupUltimateStealthDriver() {
        console.log('🚀 Khởi động Chrome ultimate stealth...');
        
        try {
            const options = new chrome.Options();
            
            options.addArguments(
                '--no-sandbox',
                '--disable-dev-shm-usage',
                '--disable-blink-features=AutomationControlled',
                '--disable-features=VizDisplayCompositor',
                '--disable-background-timer-throttling',
                '--disable-renderer-backgrounding',
                '--disable-web-security',
                '--disable-features=TranslateUI',
                '--no-default-browser-check',
                '--no-first-run',
                '--disable-extensions',
                '--disable-plugins',
                '--disable-component-extensions-with-background-pages',
                '--mute-audio',
                '--window-size=1920,1080',
                '--remote-debugging-port=0',
                '--user-agent=Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
            );

            options.excludeSwitches([
                'enable-automation',
                'enable-logging'
            ]);

            this.driver = await new Builder()
                .forBrowser('chrome')
                .setChromeOptions(options)
                .build();

            await this.injectUltimateStealthScripts();
            console.log('✅ Chrome ultimate stealth đã sẵn sàng');
            return true;
            
        } catch (error) {
            console.error('❌ Lỗi khởi động Chrome:', error.message);
            return false;
        }
    }

    async injectUltimateStealthScripts() {
        await this.driver.executeScript(`
            Object.defineProperty(navigator, 'webdriver', { get: () => false });
            Object.defineProperty(navigator, 'plugins', { 
                get: () => [1, 2, 3, 4, 5] 
            });
            Object.defineProperty(navigator, 'languages', { 
                get: () => ['en-US', 'en', 'vi-VN', 'vi'] 
            });
        `);
    }

    async waitForElement(selectors, timeout = 15000) {
        for (const selector of selectors) {
            try {
                const element = await this.driver.wait(
                    until.elementLocated(By.css(selector)), 
                    timeout
                );
                await this.driver.wait(until.elementIsVisible(element), timeout);
                return element;
            } catch (e) {
                continue;
            }
        }
        return null;
    }

    async findAndClick(selectors, timeout = 10000) {
        const element = await this.waitForElement(selectors, timeout);
        if (element) {
            await element.click();
            return true;
        }
        return false;
    }

    async findAndType(selectors, text, timeout = 10000) {
        const element = await this.waitForElement(selectors, timeout);
        if (element) {
            await element.clear();
            await element.sendKeys(text);
            return true;
        }
        return false;
    }
// --------------------------------------------------------------------
// ==================== PHƯƠNG THỨC XỬ LÝ CAPTCHA ====================
// --------------------------------------------------------------------
    async solveRecaptcha() {
        console.log('🤖 Đang kiểm tra Recaptcha...');

        // 1. Tìm iframe của reCAPTCHA
        const recaptchaIframeSelectors = [
            'iframe[title*="recaptcha challenge"]',
            'iframe[name*="a-"]'
        ];
        
        let recaptchaIframe = null;
        for (const selector of recaptchaIframeSelectors) {
            try {
                // Đợi 5 giây để xác định có iframe Captcha hay không
                recaptchaIframe = await this.driver.wait(
                    until.elementLocated(By.css(selector)), 
                    5000
                );
                if (recaptchaIframe) break;
            } catch (e) {
                continue;
            }
        }
        
        if (!recaptchaIframe) {
            console.log('✅ Không tìm thấy Recaptcha, tiếp tục...');
            return true; 
        }

        console.log('⚠️ Đã tìm thấy Recaptcha! Đang gọi Captcha Solver API...');
        
        if (!this.captchaUrl) {
            console.error('❌ Thiếu NEXT_CAPTCHA_PROXY_URL. Không thể giải Captcha.');
            return false;
        }
        
        try {
            // Lấy sitekey và URL hiện tại
            const sitekey = await this.driver.executeScript(
                "const el = document.querySelector('[data-sitekey]'); return el ? el.getAttribute('data-sitekey') : null;"
            );
            const pageUrl = await this.driver.getCurrentUrl();

            if (!sitekey) {
                console.error('❌ Không tìm thấy sitekey Captcha.');
                return false;
            }
            console.log(`🌐 Sitekey: ${sitekey}, URL: ${pageUrl}`);

            // Gọi API giải Captcha
            const response = await axios.post(this.captchaUrl, {
                sitekey: sitekey,
                url: pageUrl,
                key: this.captchaKey // Thêm API Key nếu cần
            });

            const captchaToken = response.data.solution; 

            if (!captchaToken) {
                console.error('❌ API không trả về solution/token.');
                return false;
            }

            console.log('✅ Đã nhận được Captcha Token. Đang Inject...');

            // Inject token vào trang web
            await this.driver.executeScript(
                `document.getElementById('g-recaptcha-response').innerHTML = '${captchaToken}';`
            );
            
            // Tìm và click nút đăng nhập để tiếp tục (thường là nút "Next")
            const nextButtonSelectors = [
                '#next', 
                '#identifierNext', 
                '#passwordNext',
                'button[type="submit"]',
                'div[role="button"]'
            ];
            
            await this.driver.sleep(2000); // Đợi 2 giây cho việc inject
            
            const nextClicked = await this.findAndClick(nextButtonSelectors, 5000);
            if (nextClicked) {
                console.log('✅ Đã click nút Submit sau khi giải Captcha.');
            } else {
                console.warn('⚠️ Không tìm thấy nút Submit, hy vọng form tự submit.');
            }
            
            return true;

        } catch (error) {
            console.error('❌ Lỗi trong quá trình giải Captcha:', error.message);
            return false;
        }
    }
// --------------------------------------------------------------------
// ==================== END CAPTCHA SOLVER ============================
// --------------------------------------------------------------------

    async handleGoogleAuthPage() {
        console.log('🔐 Đang xử lý trang đăng nhập Google...');
        
        await this.driver.sleep(3000);

        const emailSelectors = [
            'input[type="email"]',
            'input[type="text"]',
            'input[name="identifier"]',
            '#identifierId',
            'input[aria-label*="Email" i]'
        ];

        const emailFound = await this.findAndType(emailSelectors, this.email);
        // 👈 THÊM: Nếu không tìm thấy trường email, có thể là trang Captcha xuất hiện ngay
        if (!emailFound && await this.solveRecaptcha() === true) {
             await this.driver.sleep(5000);
             const emailFoundRetry = await this.findAndType(emailSelectors, this.email);
             if (!emailFoundRetry) return false;
        } else if (!emailFound) {
             return false;
        }

        const nextButtonSelectors = [
            '#identifierNext',
            'button[type="button"]',
            'div[role="button"]'
        ];

        let nextClicked = await this.findAndClick(nextButtonSelectors);
        if (!nextClicked) {
            try {
                const emailField = await this.waitForElement(emailSelectors);
                if (emailField) {
                    await emailField.sendKeys(Key.ENTER);
                    nextClicked = true;
                }
            } catch (e) {}
        }

        if (!nextClicked) return false;

        await this.driver.sleep(5000);

        // 👈 ĐÃ THÊM: Kiểm tra và giải Captcha sau bước Email (thường xảy ra ở đây)
        if (await this.solveRecaptcha() === false) {
             console.log('❌ Giải Captcha thất bại sau bước Email.');
             return false;
        }
        
        await this.driver.sleep(5000);

        const passwordSelectors = [
            'input[type="password"]',
            'input[name="password"]',
            'input[aria-label*="Password" i]'
        ];

        const passwordFound = await this.findAndType(passwordSelectors, this.password);
        if (!passwordFound) return false;

        const signinButtonSelectors = [
            '#passwordNext',
            'button[type="submit"]',
            'div[role="button"]'
        ];

        let signinClicked = await this.findAndClick(signinButtonSelectors);
        if (!signinClicked) {
            try {
                const passwordField = await this.waitForElement(passwordSelectors);
                if (passwordField) {
                    await passwordField.sendKeys(Key.ENTER);
                    signinClicked = true;
                }
            } catch (e) {}
        }

        if (!signinClicked) return false;

        try {
            await this.driver.wait(until.urlContains('mail.google.com'), 30000);
            console.log('🎉 Đăng nhập thành công!');
            return true;
        } catch (error) {
            return false;
        }
    }

    async tryMultipleLoginMethods() {
        console.log('🔄 Đang thử nhiều phương pháp đăng nhập...');
        
        const loginUrls = [
            'https://accounts.google.com/ServiceLogin?service=mail&continue=https://mail.google.com/',
            'https://mail.google.com/'
        ];

        for (const url of loginUrls) {
            console.log(`🌐 Thử URL: ${url}`);
            
            try {
                await this.driver.get(url);
                await this.driver.sleep(5000);

                const currentUrl = await this.driver.getCurrentUrl();
                if (currentUrl.includes('mail.google.com/mail/u/0/#inbox')) {
                    console.log('✅ Đã đăng nhập sẵn');
                    return true;
                }

                const loginSuccess = await this.handleGoogleAuthPage();
                if (loginSuccess) return true;

            } catch (error) {
                continue;
            }
        }
        return false;
    }

    // ==================== PHẦN LẤY OTP VỚI LỌC KỸ 6 CHỮ SỐ ====================

    async findSearchBox() {
        console.log('🔍 Đang tìm ô search...');
        
        const searchSelectors = [
            'input[aria-label*="Search"]',
            'input[placeholder*="Search"]',
            'input[name="q"]',
            '.gb_fe input',
            '.gb_f input',
            '[role="search"] input'
        ];
        
        for (const selector of searchSelectors) {
            try {
                const element = await this.driver.findElement(By.css(selector));
                const isDisplayed = await element.isDisplayed();
                if (isDisplayed) {
                    console.log(`✅ Đã tìm thấy search box: ${selector}`);
                    return element;
                }
            } catch (e) {
                continue;
            }
        }
        
        console.log('❌ Không tìm thấy search box');
        return null;
    }

    async searchWithUrl() {
        console.log('🌐 Đang tìm kiếm bằng URL...');
        
        try {
            const searchQuery = encodeURIComponent('is:unread (verification OR code OR OTP OR mã) newer_than:1h');
            const searchUrl = `https://mail.google.com/mail/u/0/#search/${searchQuery}`;
            
            await this.driver.get(searchUrl);
            await this.driver.sleep(5000);
            
            console.log('✅ Đã thực hiện search bằng URL');
            return true;
        } catch (error) {
            console.error('❌ Lỗi search bằng URL:', error.message);
            return false;
        }
    }

    async searchOTPEmails() {
        console.log('🔍 Đang tìm kiếm email OTP...');
        
        try {
            const searchBox = await this.findSearchBox();
            
            if (searchBox) {
                await searchBox.clear();
                await searchBox.sendKeys('is:unread verification OR code OR OTP OR mã', Key.RETURN);
            } else {
                await this.searchWithUrl();
            }
            
            await this.driver.sleep(5000);
            
            const emailSelectors = [
                'tr.zA.zE', // Unread emails first
                'tr.zA',
                'tr[role="row"]',
                'div[role="main"] tr',
                '[gh="tl"] tr',
                '.Bs tr'
            ];
            
            let emails = [];
            for (const selector of emailSelectors) {
                try {
                    const foundEmails = await this.driver.findElements(By.css(selector));
                    if (foundEmails.length > 0) {
                        console.log(`✅ Tìm thấy ${foundEmails.length} email với selector: ${selector}`);
                        emails = foundEmails;
                        break;
                    }
                } catch (e) {
                    continue;
                }
            }
            
            if (emails.length === 0) {
                console.log('📭 Không tìm thấy email OTP nào');
                return null;
            }
            
            console.log(`✅ Tìm thấy ${emails.length} email OTP`);
            return emails;
            
        } catch (error) {
            console.error('❌ Lỗi tìm kiếm email:', error.message);
            return null;
        }
    }

    async extractOTPFromEmail(emailElement) {
        // Tắt chặn cửa sổ mới (đôi khi click sẽ mở cửa sổ chat/pop-up)
        try {
             await this.driver.executeScript("window.onclick = function() { return false; }");
        } catch (e) {}

        try {
            console.log('📧 Đang mở email...');
            await emailElement.click();
            await this.driver.sleep(4000);
            
            const contentSelectors = [
                'div.ii.gt',
                'div.a3s.aiL',
                'div[dir="ltr"]',
                '.msg',
                'div[role="main"]'
            ];
            
            let emailContent = '';
            for (const selector of contentSelectors) {
                try {
                    const element = await this.driver.wait(until.elementLocated(By.css(selector)), 5000);
                    emailContent = await element.getText();
                    if (emailContent && emailContent.trim().length > 10) {
                        console.log('✅ Đã lấy được nội dung email');
                        break;
                    }
                } catch (e) {
                    continue;
                }
            }
            
            if (!emailContent) {
                // Fallback lấy toàn bộ nội dung body
                emailContent = await this.driver.findElement(By.css('body')).getText();
            }
            
            console.log('🔍 Đang quét tìm OTP...');
            
            // LỌC KỸ OTP 6 CHỮ SỐ
            const otp = this.findStrictOTP(emailContent);
            
            if (otp) {
                console.log(`🎉 Tìm thấy OTP: ${otp}`);
                return otp;
            } else {
                console.log('❌ Không tìm thấy OTP 6 chữ số trong email');
                // console.log('Nội dung mẫu:', emailContent.substring(0, 300));
                return null;
            }
            
        } catch (error) {
            console.error('❌ Lỗi trích xuất OTP:', error.message);
            return null;
        }
    }

    findStrictOTP(text) {
        if (!text) return null;
        
        // Chuẩn hóa text: thay thế nhiều khoảng trắng bằng 1 khoảng
        const cleanText = text.replace(/\s+/g, ' ');
        
        console.log('🔎 Đang lọc OTP 6 chữ số...');
        
        // DANH SÁCH PATTERNS ƯU TIÊN CHO OTP 6 CHỮ SỐ
        const strictPatterns = [
            // Pattern 1: OTP đứng độc lập (6 chữ số riêng biệt)
            /\b(\d{6})\b/,
            
            // Pattern 2: OTP sau từ khóa "code", "mã", "OTP"
            /(?:code|mã|OTP|verification code)[\s:]*[là\s]*[:\s]*(\d{6})\b/i,
            
            // Pattern 3: OTP trong câu thông báo phổ biến
            /(?:is|là|mã số|mã code)[\s:]*(\d{6})\b/i,
            
            // Pattern 4: OTP trong dấu ngoặc hoặc định dạng đặc biệt
            /[\[\(]?\s*(\d{6})\s*[\]\)]?/,
            
            // Pattern 5: OTP sau số điện thoại hoặc thông tin cá nhân (ít có 6 số liên tiếp)
            /(?<!\d)(\d{6})(?!\d)/,
            
            // Pattern 6: OTP trong email template phổ biến
            /(?:your code|your OTP|mã của bạn)[\s:]*[is\s]*(\d{6})\b/i,
            
            // Pattern 7: OTP với từ khóa security
            /(?:security code|security verification)[\s:]*(\d{6})\b/i,
            
            // Pattern 8: OTP với từ khóa xác minh
            /(?:xác minh|verification)[\s:]*(\d{6})\b/i,
            
            // Pattern 9: OTP trong định dạng "123-456" hoặc "123 456"
            /(\d{3})[\s\-]?(\d{3})/,
            
            // Pattern 10: OTP sau các từ khóa tiếng Việt
            /(?:mã xác thực|mã xác minh|mã bảo mật)[\s:]*(\d{6})\b/i
        ];
        
        // Thử các pattern ưu tiên trước
        for (const pattern of strictPatterns) {
            const match = cleanText.match(pattern);
            if (match) {
                let code = match[1] || match[0];
                
                // Clean code: chỉ giữ số
                code = code.replace(/\D/g, '');
                
                // Validate nghiêm ngặt: phải đúng 6 chữ số
                if (/^\d{6}$/.test(code)) {
                    // console.log(`✅ Tìm thấy OTP với pattern: ${pattern}`);
                    
                    // Kiểm tra context xung quanh để xác nhận
                    const context = this.getOTPContext(cleanText, code);
                    if (this.isValidOTPContext(context)) {
                        console.log(`✅ Context hợp lệ, chọn OTP: ${code}`);
                        return code;
                    } else {
                        // console.log(`⚠️ Context không hợp lệ: ${context}`);
                    }
                }
            }
        }
        
        // Fallback: tìm tất cả chuỗi 6 số và lọc thủ công
        console.log('🔄 Đang quét toàn bộ nội dung...');
        const allSixDigitNumbers = cleanText.match(/\b\d{6}\b/g) || [];
        
        if (allSixDigitNumbers.length > 0) {
            console.log(`📊 Tìm thấy ${allSixDigitNumbers.length} chuỗi 6 số:`, allSixDigitNumbers);
            
            // Lọc các số hợp lệ
            for (const number of allSixDigitNumbers) {
                const context = this.getOTPContext(cleanText, number);
                if (this.isValidOTPContext(context)) {
                    console.log(`✅ Tìm thấy OTP hợp lệ (Fallback): ${number} (context: ${context})`);
                    return number;
                }
            }
        }
        
        return null;
    }

    getOTPContext(text, code) {
        const index = text.indexOf(code);
        if (index === -1) return '';
        
        // Lấy 50 ký tự trước và sau OTP
        const start = Math.max(0, index - 50);
        const end = Math.min(text.length, index + code.length + 50);
        return text.substring(start, end).replace(/\s+/g, ' ').trim();
    }

    isValidOTPContext(context) {
        if (!context) return false;
        
        const lowerContext = context.toLowerCase();
        
        // Các từ khóa xác nhận OTP (POSITIVE)
        const positiveKeywords = [
            'code', 'otp', 'mã', 'verification', 'xác minh', 'xác thực',
            'security', 'bảo mật', 'confirm', 'mã số', 'mã code',
            'your code', 'your otp', 'mã của bạn', 'one-time',
            'password', 'mật mã', 'authentication'
        ];
        
        // Các từ khóa loại trừ (NEGATIVE - không phải OTP)
        const negativeKeywords = [
            'phone', 'số điện thoại', 'telephone', 'mobile',
            'date', 'ngày', 'tháng', 'năm', 
            'time', 'giờ', 'phút', 'giây',
            'price', 'giá', 'cost', 'amount', 'số tiền',
            'zip', 'postal', 'mã bưu điện', 'postcode',
            'order', 'đơn hàng', 'invoice', 'hóa đơn',
            'account', 'tài khoản', 'id', 'identifier'
        ];
        
        // Đếm điểm positive và negative
        let positiveScore = 0;
        let negativeScore = 0;
        
        positiveKeywords.forEach(keyword => {
            if (lowerContext.includes(keyword)) positiveScore++;
        });
        
        negativeKeywords.forEach(keyword => {
            if (lowerContext.includes(keyword)) negativeScore++;
        });
        
        // console.log(`📈 Context score: +${positiveScore} / -${negativeScore}`);
        
        // OTP hợp lệ khi có từ khóa positive và không có từ khóa negative mạnh
        return positiveScore > 0 && negativeScore === 0;
    }

    async scanInboxForOTP() {
        console.log('📨 Đang quét trực tiếp hộp thư đến...');
        
        try {
            await this.driver.get('https://mail.google.com/mail/u/0/#inbox');
            await this.driver.sleep(5000);
            
            // Tìm các email CHƯA ĐỌC
            const unreadEmails = await this.driver.findElements(By.css('tr.zA.zE'));
            
            if (unreadEmails.length === 0) {
                console.log('📭 Không có email chưa đọc nào');
                return null;
            }
            
            console.log(`✅ Tìm thấy ${unreadEmails.length} email chưa đọc`);
            
            for (let i = 0; i < Math.min(unreadEmails.length, 5); i++) {
                console.log(`📧 Đang kiểm tra email ${i + 1}...`);
                
                // Phải lấy lại element vì DOM có thể thay đổi sau khi mở/đóng email
                const currentUnreadEmails = await this.driver.findElements(By.css('tr.zA.zE'));
                if (i >= currentUnreadEmails.length) break;

                const otp = await this.extractOTPFromEmail(currentUnreadEmails[i]);
                if (otp) {
                    return otp;
                }
                
                // Quay lại Inbox để kiểm tra email tiếp theo
                await this.driver.get('https://mail.google.com/mail/u/0/#inbox');
                await this.driver.sleep(2000);
            }
            
            return null;
            
        } catch (error) {
            console.error('❌ Lỗi quét inbox:', error.message);
            return null;
        }
    }

    async waitForOTP(maxAttempts = 10) {
        console.log(`⏳ Đang chờ OTP (${maxAttempts} lần thử)...`);
        
        for (let attempt = 1; attempt <= maxAttempts; attempt++) {
            console.log(`\n🔄 Lần thử ${attempt}/${maxAttempts}`);
            
            try {
                let otp = null;
                const emails = await this.searchOTPEmails();
                
                if (emails && emails.length > 0) {
                    // Thử trích xuất từ email đầu tiên
                    otp = await this.extractOTPFromEmail(emails[0]);
                }
                
                if (!otp) {
                    console.log('🔄 Thử quét trực tiếp inbox (tìm email chưa đọc)...');
                    otp = await this.scanInboxForOTP();
                }
                
                if (otp) {
                    return otp;
                }
                
                if (attempt < maxAttempts) {
                    console.log('⏸️ Chờ 10 giây...');
                    await this.driver.sleep(10000);
                }
                
            } catch (error) {
                console.error(`❌ Lỗi lần thử ${attempt}:`, error.message);
                if (attempt < maxAttempts) {
                    await this.driver.sleep(10000);
                }
            }
        }
        
        return null;
    }

    async run() {
        try {
            console.log('🎯 Gmail OTP Reader - Lọc OTP 6 chữ số');
            console.log('=====================================');
            
            if (!this.email || !this.password) {
                console.error('❌ Thiếu thông tin đăng nhập trong .env');
                return null;
            }

            console.log('📧 Email:', this.email);
            
            const driverReady = await this.setupUltimateStealthDriver();
            if (!driverReady) return null;

            const loginSuccess = await this.tryMultipleLoginMethods();
            if (!loginSuccess) {
                console.log('❌ Không thể đăng nhập. Vui lòng kiểm tra Captcha Solver hoặc thông tin đăng nhập.');
                return null;
            }

            console.log('\n✅ ĐÃ ĐĂNG NHẬP THÀNH CÔNG!');
            console.log('🔍 Bắt đầu tìm kiếm OTP 6 chữ số...\n');

            const otp = await this.waitForOTP(15);
            
            if (otp) {
                console.log('\n🎉 🎉 🎉 THÀNH CÔNG! 🎉 🎉 🎉');
                console.log(`✨ MÃ OTP 6 CHỮ SỐ: ${otp}`);
                
                fs.writeFileSync('otp.txt', otp);
                console.log('💾 Đã lưu OTP vào file: otp.txt');
                
                const log = `[${new Date().toISOString()}] OTP: ${otp}\n`;
                fs.appendFileSync('otp-history.log', log);
                console.log('📝 Đã ghi log vào: otp-history.log');
                
                return otp;
            } else {
                console.log('\n❌ Không tìm thấy OTP 6 chữ số');
                return null;
            }
            
        } catch (error) {
            console.error('💥 Lỗi nghiêm trọng:', error.message);
            return null;
        } finally {
            if (this.driver) {
                await this.driver.quit();
                console.log('🔒 Đã đóng trình duyệt');
            }
        }
    }
}

// Chạy chương trình
async function main() {
    const gmail = new UltimateStealthGmail();
    const otp = await gmail.run();
    
    if (otp) {
        console.log('\n✨ KẾT QUẢ CUỐI CÙNG:');
        console.log('════════════════════════');
        console.log(`   🔐 MÃ OTP: ${otp}`);
        console.log('════════════════════════');
        console.log('📁 File đã lưu: otp.txt');
        console.log('📝 Log: otp-history.log');
    } else {
        console.log('\n💔 KHÔNG THỂ LẤY OTP 6 CHỮ SỐ');
        console.log('💡 Kiểm tra:');
        console.log('   - Email OTP đã được gửi chưa?');
        console.log('   - OTP có đúng 6 chữ số không?');
        console.log('   - Kiểm tra spam folder');
        console.log('   - **Đặc biệt:** API Giải Captcha có hoạt động không?');
    }
}

if (require.main === module) {
    main();
}

module.exports = { UltimateStealthGmail };