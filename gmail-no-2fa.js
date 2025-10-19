require('dotenv').config();
const { Builder, By, Key, until } = require('selenium-webdriver');
const chrome = require('selenium-webdriver/chrome');
const path = require('path');
const fs = require('fs');

class GmailNo2FA {
    constructor() {
        this.driver = null;
        this.email = process.env.GMAIL_EMAIL;
        this.password = process.env.GMAIL_PASSWORD;
        this.userDataDir = path.join(__dirname, 'chrome-profile');
        this.isFirstTime = !fs.existsSync(this.userDataDir);
    }

    async setupDriverWithProfile() {
        console.log('🚀 Khởi động Chrome với user profile...');
        
        try {
            if (!fs.existsSync(this.userDataDir)) {
                fs.mkdirSync(this.userDataDir, { recursive: true });
            }

            const options = new chrome.Options();
            options.addArguments(
                `--user-data-dir=${this.userDataDir}`,
                '--profile-directory=Default',
                '--no-sandbox',
                '--disable-dev-shm-usage',
                '--start-maximized'
            );
            options.excludeSwitches('enable-automation');

            this.driver = await new Builder()
                .forBrowser('chrome')
                .setChromeOptions(options)
                .build();

            console.log('✅ Trình duyệt đã sẵn sàng với profile');
            return true;
        } catch (error) {
            console.error('❌ Lỗi khởi động trình duyệt:', error);
            return false;
        }
    }

    async waitForManualLogin() {
        console.log('\n📋 HƯỚNG DẪN ĐĂNG NHẬP THỦ CÔNG:');
        console.log('================================');
        console.log('1. Trình duyệt Chrome sẽ mở ra');
        console.log('2. Bạn đăng nhập THỦ CÔNG vào Gmail');
        console.log('3. Sau khi thấy hộp thư đến, ĐÓNG TRÌNH DUYỆT');
        console.log('4. Script sẽ tự động chạy tiếp');
        console.log('================================\n');

        await this.driver.get('https://mail.google.com');
        console.log('⏳ Đang chờ bạn đăng nhập thủ công...');

        try {
            await this.driver.wait(until.urlContains('mail.google.com/mail/u/0/#inbox'), 300000);
            console.log('✅ Đã đăng nhập thành công!');
            
            // Đóng trình duyệt để lưu session
            await this.driver.quit();
            this.driver = null;
            
            console.log('💾 Session đã được lưu. Lần sau sẽ chạy tự động.');
            return true;
        } catch (error) {
            console.error('❌ Hết thời gian chờ đăng nhập');
            return false;
        }
    }

    async checkAutoLogin() {
        try {
            await this.driver.get('https://mail.google.com');
            await this.driver.sleep(5000);
            
            const currentUrl = await this.driver.getCurrentUrl();
            const isLoggedIn = currentUrl.includes('mail.google.com/mail/u/0/#inbox');
            
            if (isLoggedIn) {
                console.log('✅ Đã tự động đăng nhập bằng saved session');
                return true;
            }
            
            return false;
        } catch (error) {
            return false;
        }
    }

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
            // Sử dụng search query trực tiếp trong URL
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
            // Thử tìm search box trước
            const searchBox = await this.findSearchBox();
            
            if (searchBox) {
                // Tìm kiếm bằng search box
                await searchBox.clear();
                await searchBox.sendKeys('is:unread verification OR code OR OTP OR mã', Key.RETURN);
            } else {
                // Fallback: tìm kiếm bằng URL
                await this.searchWithUrl();
            }
            
            // Chờ kết quả tìm kiếm
            await this.driver.sleep(5000);
            
            // Tìm emails với nhiều selector khác nhau
            const emailSelectors = [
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
        try {
            console.log('📧 Đang mở email...');
            await emailElement.click();
            await this.driver.sleep(4000);
            
            // Lấy nội dung email từ nhiều selector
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
                    const element = await this.driver.findElement(By.css(selector));
                    emailContent = await element.getText();
                    if (emailContent && emailContent.trim().length > 10) {
                        console.log('✅ Đã lấy được nội dung email');
                        break;
                    }
                } catch (e) {
                    continue;
                }
            }
            
            // Fallback: lấy toàn bộ nội dung trang
            if (!emailContent) {
                emailContent = await this.driver.findElement(By.css('body')).getText();
            }
            
            console.log('🔍 Đang quét tìm OTP...');
            
            // Các pattern tìm OTP
            const patterns = [
                /\b\d{6}\b/,  // 6 chữ số
                /\b\d{4,8}\b/, // 4-8 chữ số
                /mã[\s:]*(\d{4,8})/i,
                /code[\s:]*(\d{4,8})/i,
                /OTP[\s:]*(\d{4,8})/i,
                /verification[\s:]*code[\s:]*(\d{4,8})/i
            ];
            
            for (const pattern of patterns) {
                const match = emailContent.match(pattern);
                if (match) {
                    const code = match[1] || match[0];
                    if (/^\d{4,8}$/.test(code)) {
                        console.log(`🎉 Tìm thấy OTP: ${code}`);
                        return code;
                    }
                }
            }
            
            console.log('❌ Không tìm thấy OTP trong email');
            console.log('Nội dung mẫu:', emailContent.substring(0, 200));
            return null;
            
        } catch (error) {
            console.error('❌ Lỗi trích xuất OTP:', error.message);
            return null;
        }
    }

    async scanInboxForOTP() {
        console.log('📨 Đang quét trực tiếp hộp thư đến...');
        
        try {
            await this.driver.get('https://mail.google.com/mail/u/0/#inbox');
            await this.driver.sleep(5000);
            
            // Tìm tất cả email chưa đọc
            const unreadEmails = await this.driver.findElements(By.css('tr.zA.zE'));
            
            if (unreadEmails.length === 0) {
                console.log('📭 Không có email chưa đọc nào');
                return null;
            }
            
            console.log(`✅ Tìm thấy ${unreadEmails.length} email chưa đọc`);
            
            // Kiểm tra 5 email mới nhất
            for (let i = 0; i < Math.min(unreadEmails.length, 5); i++) {
                console.log(`📧 Đang kiểm tra email ${i + 1}...`);
                
                const otp = await this.extractOTPFromEmail(unreadEmails[i]);
                if (otp) {
                    return otp;
                }
                
                // Quay lại inbox
                await this.driver.get('https://mail.google.com/mail/u/0/#inbox');
                await this.driver.sleep(2000);
            }
            
            return null;
            
        } catch (error) {
            console.error('❌ Lỗi quét inbox:', error.message);
            return null;
        }
    }

    async waitForOTP(maxAttempts = 3) {
        console.log(`⏳ Đang chờ OTP (${maxAttempts} lần thử)...`);
        
        for (let attempt = 1; attempt <= maxAttempts; attempt++) {
            console.log(`\n🔄 Lần thử ${attempt}/${maxAttempts}`);
            
            try {
                // Thử tìm kiếm trước
                let otp = null;
                const emails = await this.searchOTPEmails();
                
                if (emails && emails.length > 0) {
                    otp = await this.extractOTPFromEmail(emails[0]);
                }
                
                // Nếu không tìm thấy, thử quét trực tiếp inbox
                if (!otp) {
                    console.log('🔄 Thử quét trực tiếp inbox...');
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
            console.log('🔐 Gmail OTP Reader - No 2FA Required');
            console.log('=====================================');
            
            if (!this.email) {
                console.error('❌ Thiếu GMAIL_EMAIL trong file .env');
                return null;
            }
            
            const driverReady = await this.setupDriverWithProfile();
            if (!driverReady) return null;

            if (this.isFirstTime) {
                console.log('🆕 LẦN ĐẦU CHẠY - CẦN ĐĂNG NHẬP THỦ CÔNG');
                const loginSuccess = await this.waitForManualLogin();
                if (!loginSuccess) return null;
                
                // Khởi động lại driver sau khi login
                await this.setupDriverWithProfile();
            }

            // Kiểm tra auto-login
            const isLoggedIn = await this.checkAutoLogin();
            if (!isLoggedIn) {
                console.log('❌ Không thể đăng nhập tự động. Cần đăng nhập thủ công lại.');
                return null;
            }

            // Tìm OTP
            const otp = await this.waitForOTP();
            
            if (otp) {
                console.log(`\n🎉 THÀNH CÔNG! Mã OTP: ${otp}`);
                fs.writeFileSync('otp.txt', otp);
                console.log('💾 Đã lưu OTP vào otp.txt');
                return otp;
            } else {
                console.log('\n❌ Không tìm thấy OTP sau nhiều lần thử');
                return null;
            }
            
        } catch (error) {
            console.error('💥 Lỗi nghiêm trọng:', error);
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
    const gmail = new GmailNo2FA();
    const otp = await gmail.run();
    
    if (otp) {
        console.log(`\n✨ KẾT QUẢ CUỐI CÙNG: ${otp}`);
    } else {
        console.log('\n💔 Không thể lấy OTP. Vui lòng thử lại.');
    }
}

if (require.main === module) {
    main();
}

module.exports = { GmailNo2FA };