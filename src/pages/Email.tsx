import { Link } from 'react-router-dom';
import { CloudDecoration } from '@/components/decorations/CloudDecoration';
import { useState, useEffect, useRef } from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";

// ============ 配置 ============
const API_BASE = 'https://letter-api.toumakazusa2420.workers.dev';
const SUBMIT_URL = `${API_BASE}/submitLetter`;
const CODE_URL = `${API_BASE}/getCode`;
const STORAGE_KEY = 'letter_verified_phone';
const AGREED_KEY = 'letter_agreed';
const SENT_KEY = 'letter_sent';
const COOLDOWN_SEC = 60;
const MIN_CONTENT = 3;
const MAX_CONTENT = 500;
const ACTIVITY_ON = true; // 活动总开关


function Email() {
  // ============ 状态 ============
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [verifiedPhone, setVerifiedPhone] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);
  const [email, setEmail] = useState('');
  const [emailError, setEmailError] = useState('');
  const [content, setContent] = useState('');
  const [contentError, setContentError] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [sendSuccess, setSendSuccess] = useState(false);
  const [showAgreement, setShowAgreement] = useState(false);
  const [agreed, setAgreed] = useState(false);

  const cooldownRef = useRef<number | null>(null);

  // ============ 初始化 ============
  useEffect(() => {
    // 1. 恢复已验证手机号（不恢复信件内容和 code 输入）
    const savedPhone = localStorage.getItem(STORAGE_KEY);
    if (savedPhone) {
      setVerifiedPhone(savedPhone);
      setPhone(savedPhone);
      setCode('123456'); // 演示/刷新兜底 mock code
    }
    // 2. 恢复已发信状态（一人限发一封，刷新也不能再发）
    if (localStorage.getItem(SENT_KEY) === 'true') {
      setSendSuccess(true);
    }
    // 3. 恢复协议勾选
    const savedAgreed = localStorage.getItem(AGREED_KEY);
    if (savedAgreed === 'true') {
      setAgreed(true);
    } else {
      // 打开页面自动弹协议
      setShowAgreement(true);
    }
    return () => {
      if (cooldownRef.current) window.clearInterval(cooldownRef.current);
    };
  }, []);

  // ============ 校验 ============
  const phoneOk = /^\d{11}$/.test(phone);
  const codeOk = /^\d{6}$/.test(code);

  const validateEmail = (v: string) => {
    if (!v) return false;
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
  };
  const emailOk = validateEmail(email);

  // 邮箱错误提示
  useEffect(() => {
    if (!email) setEmailError('');
    else if (!emailOk) setEmailError('邮箱格式不正确');
    else setEmailError('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [email]);

  const contentLen = content.length;
  const contentOk = contentLen >= MIN_CONTENT && contentLen <= MAX_CONTENT;
  useEffect(() => {
    if (!content.trim()) setContentError('内容不能为空');
    else if (contentLen < MIN_CONTENT) setContentError(`至少输入 ${MIN_CONTENT} 字`);
    else if (contentLen > MAX_CONTENT) setContentError(`最多 ${MAX_CONTENT} 字`);
    else setContentError('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [content]);

  // ============ 按钮可用态 ============
  const canSend =
    ACTIVITY_ON &&
    !!verifiedPhone &&
    (verifiedPhone ? true : codeOk) &&  // 已验证后跳过 codeOk（刷新后 code 不缓存）
    emailOk &&
    contentOk &&
    agreed &&
    !isSending &&
    !sendSuccess;

  // ============ 获取验证码（真实 POST /getCode + 降级演示模式） ============
  const handleSendCode = async () => {
    if (cooldown > 0 || verifiedPhone) return;
    if (!phoneOk) return;
    setCooldown(1); // 先禁用按钮

    let useMockCode = false;
    try {
      const res = await fetch(CODE_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ phone }),
      });
      const data = await res.json().catch(() => ({}));
      // 后端返回 { verifyCode: 'xxxxxx', ... }
      if (res.ok && data.verifyCode) {
        setCode(String(data.verifyCode).slice(0, 6));
        setVerifiedPhone(phone);
        localStorage.setItem(STORAGE_KEY, phone);
      } else {
        useMockCode = true;
      }
    } catch (err) {
      console.warn('getCode 接口未上线或请求失败，进入演示模式:', err);
      useMockCode = true;
    }

    if (useMockCode) {
      const MOCK_CODE = '123456';
      setCode(MOCK_CODE);
      setVerifiedPhone(phone);
      localStorage.setItem(STORAGE_KEY, phone);
    }

    // 60s 倒计时
    let left = COOLDOWN_SEC;
    setCooldown(left);
    cooldownRef.current = window.setInterval(() => {
      left--;
      if (left <= 0) {
        window.clearInterval(cooldownRef.current!);
        cooldownRef.current = null;
        setCooldown(0);
      } else {
        setCooldown(left);
      }
    }, 1000);
  };

  const handleLogout = () => {
    setVerifiedPhone(null);
    setPhone('');
    setCode('');
    localStorage.removeItem(STORAGE_KEY);
    if (cooldownRef.current) {
      window.clearInterval(cooldownRef.current);
      cooldownRef.current = null;
    }
    setCooldown(0);
  };

  // ============ 重置表单 ============
  const handleReset = () => {
    setPhone('');
    setCode('');
    setVerifiedPhone(null);
    setEmail('');
    setEmailError('');
    setContent('');
    setContentError('');
    setAgreed(false);
    setSendSuccess(false);
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem(AGREED_KEY);
    localStorage.removeItem(SENT_KEY);
    if (cooldownRef.current) {
      window.clearInterval(cooldownRef.current);
      cooldownRef.current = null;
    }
    setCooldown(0);
  };

  // ============ 提交 ============
  const handleSend = async () => {
    if (!canSend) {
      if (!agreed) {
        setShowAgreement(true);
      }
      return;
    }

    setIsSending(true);
    try {
      const res = await fetch(SUBMIT_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ phone: verifiedPhone, code, email: email.trim(), content }),
      });
      const data = await res.json().catch(() => ({ code: -1, msg: '服务器异常' }));

      // 按后端 code 分支处理
      if (data.code === 0) {
        // 成功
        setSendSuccess(true);
        localStorage.setItem(SENT_KEY, 'true');
      } else {
        // 失败
        let msg = data.msg || '提交失败，请稍后重试';
        if (msg === '内容包含违规词') {
          msg = '内容包含违规词，信件无法发出';
        }
        alert(msg);
      }
    } catch (err: any) {
      alert('网络异常，请稍后重试');
    } finally {
      setIsSending(false);
    }
  };

  // ============ 渲染 ============
  const maskPhone = (p: string) => p.slice(0, 3) + '****' + p.slice(7);
  const locked = ACTIVITY_ON && !verifiedPhone;

  return (
    <div className="min-h-screen bg-[#F8F9FA] text-foreground p-4 sm:p-8 relative overflow-hidden">
      <CloudDecoration />
      <div className="absolute top-0 left-0 right-0 h-1.5 bg-gradient-to-r from-transparent via-primary/50 to-transparent" />
      <div className="absolute bottom-0 left-0 right-0 h-1 bg-gradient-to-r from-transparent via-secondary/30 to-transparent" />

      <div className="relative z-10">
        <Link to="/" className="inline-flex items-center gap-2 mb-8 text-muted-foreground hover:text-primary transition-colors group">
          <svg className="w-4 h-4 transform group-hover:-translate-x-1 transition-transform" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
          </svg>
          返回首页
        </Link>

        <div className="text-center mb-10 animate-fade-in">
          <div className="inline-flex items-center gap-3 mb-3">
            <div className="w-10 h-0.5 bg-gradient-to-r from-transparent to-secondary" />
            <span className="text-secondary text-sm tracking-widest">特别的人</span>
            <div className="w-10 h-0.5 bg-gradient-to-l from-transparent to-secondary" />
          </div>
          <h1 className="text-3xl sm:text-4xl md:text-5xl font-bold text-foreground font-serif">一封匿名信</h1>
          <p className="text-muted-foreground mt-2">
            如果<span className="text-primary font-bold text-lg drop-shadow-sm">只有一封信</span> 你会写给谁
            <span className="inline-block ml-3 px-2 py-0.5 text-xs bg-primary/10 text-primary rounded-full align-middle">一人限发一封</span>
          </p>
        </div>

        <div className="max-w-2xl mx-auto space-y-6">
          {/* 活动关闭 */}
          {!ACTIVITY_ON && (
            <div className="bg-yellow-50 border border-yellow-200 rounded-xl p-6 text-center">
              <p className="text-yellow-800">🎋 活动暂未开启，敬请期待～</p>
            </div>
          )}

          {/* 成功页（永久禁用） */}
          {ACTIVITY_ON && sendSuccess && (
            <div className="bg-white rounded-xl p-8 shadow-sm animate-fade-in text-center">
              <div className="text-5xl mb-3">✉️</div>
              <h2 className="text-xl font-bold text-primary mb-2">信件已寄出</h2>
              <p className="text-muted-foreground text-sm">它会悄悄抵达那个你想告诉的人。</p>
              <p className="text-muted-foreground text-sm mb-4">愿它被温柔阅读。</p>
              <p className="text-xs text-primary bg-primary/10 rounded-full px-3 py-1 inline-block mb-4">🫧 一人限发一封</p>
              <div>
                <button
                  onClick={handleReset}
                  type="button"
                  className="px-5 py-2 rounded-full text-sm bg-white border border-border text-muted-foreground hover:text-foreground hover:border-primary transition-colors"
                >
                  重置（测试用）
                </button>
              </div>
            </div>
          )}

          {ACTIVITY_ON && !sendSuccess && (
            <>
              {/* 手机号 + 验证码 */}
              <div className="bg-white rounded-xl p-6 shadow-sm animate-fade-in">
                <div className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium mb-2">手机号码</label>
                    <input
                      type="tel"
                      inputMode="numeric"
                      maxLength={11}
                      value={phone}
                      disabled={!!verifiedPhone}
                      onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 11))}
                      onBlur={() => {
                        if (phone && !phoneOk) alert('手机号应为 11 位数字');
                      }}
                      className={`w-full p-3 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/50 ${verifiedPhone ? 'bg-muted text-muted-foreground cursor-not-allowed' : 'border-border'}`}
                      placeholder="请输入 11 位手机号"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-2">验证码</label>
                    <div className="flex gap-3">
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        value={code}
                        disabled={!!verifiedPhone}
                        onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                        className={`flex-1 p-3 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/50 ${verifiedPhone ? 'bg-muted text-muted-foreground cursor-not-allowed' : 'border-border'}`}
                        placeholder="6 位数字验证码"
                      />
                      <button
                        type="button"
                        onClick={handleSendCode}
                        disabled={!!verifiedPhone || !phoneOk || cooldown > 0}
                        className={`px-4 py-3 rounded-lg text-sm whitespace-nowrap transition-colors ${
                          verifiedPhone || !phoneOk || cooldown > 0
                            ? 'bg-muted text-muted-foreground cursor-not-allowed'
                            : 'bg-primary text-white hover:bg-primary/90'
                        }`}
                      >
                        {verifiedPhone ? '已验证' : cooldown > 0 ? `${cooldown}s 后重发` : '获取验证码'}
                      </button>
                    </div>
                  </div>
                  {verifiedPhone && (
                    <div className="flex items-center justify-between bg-green-50 border border-green-200 rounded-lg px-4 py-2">
                      <span className="text-sm text-green-700">✓ 手机号 {maskPhone(verifiedPhone)} 已验证</span>
                      <button onClick={handleLogout} className="text-xs text-green-600 hover:underline">退出</button>
                    </div>
                  )}
                </div>
              </div>

              {/* 信件内容 */}
              <div className="bg-white rounded-xl p-6 shadow-sm animate-fade-in">
                {locked && (
                  <div className="text-sm text-muted-foreground mb-3 flex items-center gap-2">
                    <span>🔒</span>
                    <span>请先完成手机号验证</span>
                  </div>
                )}
                <div className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium mb-2">收件人邮箱</label>
                    <input
                      type="email"
                      value={email}
                      disabled={locked}
                      onChange={(e) => setEmail(e.target.value)}
                      className={`w-full p-3 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/50 ${
                        emailError ? 'border-red-500' : 'border-border'
                      } ${locked ? 'bg-muted text-muted-foreground cursor-not-allowed' : ''}`}
                      placeholder={locked ? '完成手机号验证后可填写' : '请输入收件人邮箱地址'}
                    />
                    {emailError && <p className="text-red-500 text-xs mt-1">{emailError}</p>}
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-2">
                      信件内容 <span className="text-muted-foreground">（{MIN_CONTENT}–{MAX_CONTENT} 字）</span>
                    </label>
                    <textarea
                      value={content}
                      disabled={locked}
                      onChange={(e) => {
                        const v = e.target.value.slice(0, MAX_CONTENT);
                        setContent(v);
                      }}
                      className={`w-full p-3 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/50 min-h-[180px] resize-none ${
                        contentError && contentLen > 0 ? 'border-red-500' : 'border-border'
                      } ${locked ? 'bg-muted text-muted-foreground cursor-not-allowed' : ''}`}
                      placeholder={locked ? '请先完成手机号验证' : '在这里写下你的心声...'}
                    />
                    <div className="flex items-center justify-between mt-1">
                      {contentError ? (
                        <span className="text-red-500 text-xs">{contentError}</span>
                      ) : (
                        <span />
                      )}
                      <span className={`text-xs ${
                        contentLen >= MAX_CONTENT ? 'text-red-500 font-semibold' :
                        contentLen >= MAX_CONTENT - 20 ? 'text-amber-600' :
                        'text-muted-foreground'
                      }`}>
                        {contentLen}/{MAX_CONTENT}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* 协议勾选 */}
              <div className="bg-white rounded-xl p-6 shadow-sm animate-fade-in">
                <label className="flex items-start gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={agreed}
                    onChange={(e) => {
                      setAgreed(e.target.checked);
                      if (e.target.checked) localStorage.setItem(AGREED_KEY, 'true');
                      else localStorage.removeItem(AGREED_KEY);
                    }}
                    className="mt-1 w-4 h-4 rounded border-border text-primary focus:ring-primary"
                  />
                  <span className="text-sm leading-relaxed">
                    我已阅读、理解并同意
                    <button type="button" onClick={(e) => { e.preventDefault(); setShowAgreement(true); }}
                      className="text-primary hover:underline ml-1">
                      《匿名信函服务使用协议V1.0》
                    </button>
                  </span>
                </label>
              </div>

              {/* 提交按钮 */}
              <div className="text-center">
                <button
                  onClick={handleSend}
                  disabled={!canSend}
                  className={`px-10 py-4 rounded-full font-bold transition-colors tracking-widest ${
                    canSend
                      ? 'bg-primary text-white hover:bg-primary/90 shadow-lg shadow-primary/25'
                      : 'bg-muted text-muted-foreground cursor-not-allowed'
                  }`}
                >
                  {isSending ? '寄出中...' : '寄 出 信 件'}
                </button>
              </div>

              <footer className="text-center text-xs text-muted-foreground leading-relaxed pt-2 pb-4">
                信件仅通过对方邮箱投递 · 不记录任何身份信息<br/>
                如有骚扰或滥用请联系站点管理员
              </footer>
            </>
          )}

          {/* 协议弹窗 */}
          <Dialog open={showAgreement} onOpenChange={setShowAgreement}>
            <DialogContent className="max-w-3xl max-h-[80vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle>《匿名信函服务使用协议》</DialogTitle>
                <DialogDescription>协议版本号：V1.0 | 发布日期：2026年12月9日</DialogDescription>
              </DialogHeader>
              <div className="space-y-4 text-sm text-muted-foreground leading-relaxed">
                <p>
                  在您（下称"用户"或"您"）使用匿名信函服务（下称"本服务"）前，请务必审慎阅读、充分理解本协议全部条款，特别是关于责任限制、用户义务及争议解决的内容。您通过勾选、点击确认等主动行为完成发送流程，即视为您已完全理解、确认同意并承诺遵守本协议的全部约定。
                </p>

                <div className="space-y-4">
                  <div>
                    <h3 className="font-semibold mb-2 text-foreground">第一条 服务确认与用户资格</h3>
                    <div className="space-y-2">
                      <p>1.1 本服务为新春限时、免费非盈利项目，为用户提供通过互联网向指定电子邮箱发送匿名信函的技术通道。服务提供方为Tsiwy，是中立的技术服务提供者。</p>
                      <p>1.2 您确认并保证：您是具有完全民事行为能力的自然人。若您不具备前述资格，请勿使用本服务。</p>
                      <p>1.3 您理解，本服务的"匿名"特性指技术层面对外隐去您的身份标识，Tsiwy后台将留存您提交的手机号、收件邮箱、信件全文，留存信息仅用于违规内容核查、固定违规证据，不会用于其他无关用途；该匿名特性不能免除您作为信息内容发布者应承担的全部法律责任。</p>
                    </div>
                  </div>

                  <div>
                    <h3 className="font-semibold mb-2 text-foreground">第二条 发送者的保证与承诺（核心义务）</h3>
                    <div className="space-y-2">
                      <p>2.1 绝对合法合规：不违反任何现行法律、法规、规章、政策及规范性文件，不涉及任何违反公序良俗的内容。</p>
                      <p>2.2 尊重他人权利：不侵犯任何第三方的知识产权、名誉权、隐私权、肖像权、商业秘密等合法权益。</p>
                      <p>2.3 内容安全：不包含任何淫秽、色情、赌博、暴力、凶杀、恐怖、歧视性或教唆犯罪的信息，亦非任何未经请求的广告、促销等垃圾信息。</p>
                      <p>2.4 责任独立承担：如因您违反上述保证或发送的内容引发任何投诉、索赔、诉讼或导致任何第三方受损，您将独立承担所有责任，并确保Tsiwy免于遭受任何损害。</p>
                    </div>
                  </div>

                  <div>
                    <h3 className="font-semibold mb-2 text-foreground">第三条 服务提供方的角色与免责</h3>
                    <div className="space-y-2">
                      <p>3.1 Tsiwy仅提供信息存储、传输及发送的技术服务，不对用户生成的内容进行任何事前审查或修改。</p>
                      <p>3.2 基于独立判断（如收到举报、投诉或行政司法指令），Tsiwy有权立即采取拦截信件、删除记录、中断服务等措施，而无需事先通知且不承担任何责任。</p>
                      <p>3.3 免责声明：对于因用户行为、不可抗力、网络状况或任何非Tsiwy过错导致的服务中断、数据丢失或任何损失，Tsiwy在法律允许的最大范围内不承担责任。</p>
                    </div>
                  </div>

                  <div>
                    <h3 className="font-semibold mb-2 text-foreground">第四条 其他</h3>
                    <div className="space-y-2">
                      <p>4.1 本协议的订立、执行、解释及争议解决均适用中华人民共和国大陆地区法律。</p>
                      <p>4.2 因本协议产生的任何争议，双方应友好协商；协商不成的，任何一方均有权将争议提交至Tsiwy所在地有管辖权的人民法院诉讼解决。</p>
                    </div>
                  </div>
                </div>
              </div>
            </DialogContent>
          </Dialog>
        </div>

        <div className="mt-12 pb-4 animate-fade-in">
          <div className="flex justify-end">
            <p className="text-muted-foreground text-xs">By Tsiwy</p>
          </div>
        </div>
      </div>
    </div>
  );
}

export default Email;
