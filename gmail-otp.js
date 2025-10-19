require('dotenv').config();
const { Builder, By, Key, until } = require('selenium-webdriver');
const chrome = require('selenium-webdriver/chrome');

class GmailOTPReader {
    constructor() {
        this.driver = null;
        this.email = process.env.GMAIL_EMAIL;
        this.password = process.env.GMAIL_PASSWORD;
        this.otpRegex = new RegExp(process.env.CODE_REGEX || '\\b\\d{4,8}\\b');
    }

    async setupDriver() {
        console.log('🚀 Đang khởi động trình duyệt...');
        
        try {
            const options = new chrome.Options();
            options.addArguments(
                '--no-sandbox',
                '--disable-dev-shm-usage',
                '--disable-blink-features=AutomationControlled',
                '--user-agent=Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
            );
            options.excludeSwitches('enable-automation');
            options.addArguments('--start-maximized'); // Mở full màn hình

            this.driver = await new Builder()
                .forBrowser('chrome')
                .setChromeOptions(options)
                .build();

            await this.driver.manage().window().maximize();
            console.log('✅ Trình duyệt đã sẵn sàng');
            return true;
        } catch (error) {
            console.error('❌ Lỗi khởi động trình duyệt:', error.message);
            return false;
        }
    }

    async waitAndType(selector, text, timeout = 10000) {
        try {
            const element = await this.driver.wait(
                until.elementLocated(By.css(selector)), timeout
            );
            await this.driver.wait(until.elementIsVisible(element), timeout);
            await this.driver.wait(until.elementIsEnabled(element), timeout);
            
            // Clear trước khi type
            await element.clear();
            await element.sendKeys(text);
            return true;
        } catch (error) {
            console.error(`❌ Lỗi khi nhập ${selector}:`, error.message);
            return false;
        }
    }

    async waitAndClick(selector, timeout = 10000) {
        try {
            const element = await this.driver.wait(
                until.elementLocated(By.css(selector)), timeout
            );
            await this.driver.wait(until.elementIsVisible(element), timeout);
            await this.driver.wait(until.elementIsEnabled(element), timeout);
            
            await element.click();
            return true;
        } catch (error) {
            console.error(`❌ Lỗi khi click ${selector}:`, error.message);
            return false;
        }
    }

    async loginGmail() {
        console.log('🔐 Đang đăng nhập Gmail...');
        
        try {
            await this.driver.get('https://accounts.google.com/ServiceLogin?service=mail&continue=https://mail.google.com/');
            await this.driver.sleep(3000);

            // Chụp ảnh màn hình để debug
            try {
                const screenshot = await this.driver.takeScreenshot();
                require('fs').writeFileSync('debug-login.png', screenshot, 'base64');
                console.log('📸 Đã chụp ảnh màn hình: debug-login.png');
            } catch (e) {
                console.log('⚠️ Không thể chụp ảnh màn hình');
            }

            // Cách 1: Thử với selector tiêu chuẩn
            console.log('🔄 Thử đăng nhập với selector tiêu chuẩn...');
            
            // Nhập email
            const emailSuccess = await this.waitAndType('input[type="email"]', this.email);
            if (!emailSuccess) {
                // Thử selector khác
                console.log('🔄 Thử selector khác cho email...');
                await this.waitAndType('input[identifier="Email"]', this.email) ||
                await this.waitAndType('input[name="identifier"]', this.email) ||
                await this.waitAndType('#identifierId', this.email);
            }

            // Click next button
            await this.waitAndClick('#identifierNext') ||
            await this.waitAndClick('button:contains("Next")') ||
            await this.waitAndClick('div[role="button"]:contains("Next")');

            await this.driver.sleep(3000);

            // Nhập password
            console.log('🔄 Đang nhập password...');
            const passwordSuccess = await this.waitAndType('input[type="password"]', this.password);
            if (!passwordSuccess) {
                console.log('🔄 Thử selector khác cho password...');
                await this.waitAndType('input[name="password"]', this.password) ||
                await this.waitAndType('input[aria-label="Enter your password"]', this.password);
            }

            // Click next button cho password
            await this.waitAndClick('#passwordNext') ||
            await this.waitAndClick('button:contains("Next")') ||
            await this.waitAndClick('div[role="button"]:contains("Next")');

            // Chờ đăng nhập thành công
            await this.driver.wait(until.urlContains('mail.google.com'), 20000);
            console.log('✅ Đăng nhập thành công');
            return true;
            
        } catch (error) {
            console.error('❌ Lỗi đăng nhập:', error.message);
            
            // Thử cách khác - truy cập trực tiếp Gmail
            console.log('🔄 Thử cách đăng nhập khác...');
            return await this.alternativeLogin();
        }
    }

    async alternativeLogin() {
        try {
            console.log('🔄 Đang thử cách đăng nhập thay thế...');
            await this.driver.get('https://mail.google.com');
            await this.driver.sleep(3000);

            // Kiểm tra nếu có form đăng nhập
            const emailInputs = await this.driver.findElements(By.css('input[type="email"], input[type="text"]'));
            if (emailInputs.length > 0) {
                await emailInputs[0].sendKeys(this.email);
                await this.driver.sleep(1000);
                
                const nextButtons = await this.driver.findElements(By.css('button, div[role="button"]'));
                for (let button of nextButtons) {
                    try {
                        const text = await button.getText();
                        if (text.toLowerCase().includes('next')) {
                            await button.click();
                            break;
                        }
                    } catch (e) {}
                }

                await this.driver.sleep(3000);

                // Nhập password
                const passwordInputs = await this.driver.findElements(By.css('input[type="password"]'));
                if (passwordInputs.length > 0) {
                    await passwordInputs[0].sendKeys(this.password);
                    await this.driver.sleep(1000);
                    
                    // Click submit
                    const submitButtons = await this.driver.findElements(By.css('button, div[role="button"]'));
                    for (let button of submitButtons) {
                        try {
                            const text = await button.getText();
                            if (text.toLowerCase().includes('next') || text.toLowerCase().includes('sign in')) {
                                await button.click();
                                break;
                            }
                        } catch (e) {}
                    }
                }
            }

            await this.driver.wait(until.urlContains('mail.google.com'), 15000);
            console.log('✅ Đăng nhập thành công với cách thay thế');
            return true;
            
        } catch (error) {
            console.error('❌ Lỗi đăng nhập thay thế:', error.message);
            return false;
        }
    }

    async searchOTPEmails() {
        console.log('🔍 Đang tìm kiếm email OTP...');
        
        try {
            const searchQuery = this.buildSearchQuery();
            
            // Đợi trang Gmail load hoàn toàn
            await this.driver.wait(until.elementLocated(By.css('input[aria-label*="Search"]')), 15000);
            
            const searchBox = await this.driver.findElement(By.css('input[aria-label*="Search"]'));
            await searchBox.clear();
            await searchBox.sendKeys(searchQuery, Key.RETURN);
            
            await this.driver.sleep(5000); // Chờ kết quả tìm kiếm
            
            const emails = await this.driver.findElements(By.css('tr.zA, div[role="main"] tr'));
            console.log(`✅ Tìm thấy ${emails.length} email`);
            
            return emails.length > 0 ? emails : null;
            
        } catch (error) {
            console.error('❌ Lỗi tìm kiếm email:', error.message);
            return null;
        }
    }

    buildSearchQuery() {
        const keywords = ['verification', 'code', 'OTP', 'mã', 'xác minh'];
        return `is:unread newer_than:1h (${keywords.join(' OR ')})`;
    }

    async extractOTPFromEmail(emailElement) {
        try {
            await emailElement.click();
            await this.driver.sleep(4000);
            
            const emailContent = await this.getEmailContent();
            if (!emailContent) return null;
            
            const otp = this.extractOTPFromText(emailContent);
            if (otp) {
                console.log(`✅ Tìm thấy OTP: ${otp}`);
                return otp;
            }
            
            return null;
            
        } catch (error) {
            console.error('❌ Lỗi trích xuất OTP:', error.message);
            return null;
        }
    }

    async getEmailContent() {
        const selectors = [
            'div.ii.gt',
            'div.a3s.aiL', 
            'div[dir="ltr"]',
            '.msg',
            'div[role="main"]'
        ];
        
        for (const selector of selectors) {
            try {
                const element = await this.driver.findElement(By.css(selector));
                const text = await element.getText();
                if (text && text.trim().length > 10) {
                    return text;
                }
            } catch (error) {
                continue;
            }
        }
        return null;
    }

    extractOTPFromText(text) {
        const cleanText = text.replace(/\s+/g, ' ');
        const patterns = [
            this.otpRegex,
            /\b\d{4,8}\b/,
            /mã[\s:]*(\d{4,8})/i,
            /code[\s:]*(\d{4,8})/i
        ];
        
        for (const pattern of patterns) {
            const match = cleanText.match(pattern);
            if (match) {
                const code = match[1] || match[0];
                if (/^\d{4,8}$/.test(code)) return code;
            }
        }
        return null;
    }

    async waitForOTP(maxAttempts = 8, delay = 10000) {
        console.log(`⏳ Đang chờ OTP (${maxAttempts} lần thử)...`);
        
        for (let attempt = 1; attempt <= maxAttempts; attempt++) {
            console.log(`\n🔄 Lần thử ${attempt}/${maxAttempts}`);
            
            try {
                await this.driver.get('https://mail.google.com');
                await this.driver.sleep(3000);
                
                const emails = await this.searchOTPEmails();
                if (emails) {
                    const otp = await this.extractOTPFromEmail(emails[0]);
                    if (otp) return otp;
                }
                
                if (attempt < maxAttempts) {
                    console.log(`⏸️ Chờ ${delay/1000}s...`);
                    await this.driver.sleep(delay);
                }
                
            } catch (error) {
                console.error(`❌ Lỗi lần thử ${attempt}:`, error.message);
                if (attempt < maxAttempts) await this.driver.sleep(delay);
            }
        }
        return null;
    }

    async run() {
        try {
            if (!this.email || !this.password) {
                console.error('❌ Thiếu thông tin đăng nhập trong .env');
                return null;
            }

            console.log('📧 Email:', this.email);
            
            const driverReady = await this.setupDriver();
            if (!driverReady) return null;

            const loginSuccess = await this.loginGmail();
            if (!loginSuccess) return null;

            const otp = await this.waitForOTP();
            if (otp) {
                console.log(`\n🎉 THÀNH CÔNG! Mã OTP: ${otp}`);
                require('fs').writeFileSync('otp.txt', otp);
                return otp;
            } else {
                console.log('\n❌ Không tìm thấy OTP');
                return null;
            }
            
        } catch (error) {
            console.error('💥 Lỗi nghiêm trọng:', error);
            return null;
        } finally {
            await this.close();
        }
    }

    async close() {
        if (this.driver) {
            await this.driver.quit();
            console.log('🔒 Đã đóng trình duyệt');
        }
    }
}

// Chạy chương trình
async function main() {
    const otpReader = new GmailOTPReader();
    const otp = await otpReader.run();
    
    if (otp) {
        console.log(`\n✨ MÃ OTP: ${otp}`);
        console.log('📁 Đã lưu vào: otp.txt');
    } else {
        console.log('\n💔 Thất bại');
    }
}

if (require.main === module) {
    main();
}

module.exports = { GmailOTPReader };