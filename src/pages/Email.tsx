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
// 走 Vercel 同源反代（/api/* → Cloudflare Worker），避开 workers.dev 在国内被 DNS 污染
const API_BASE = '/api';
const SUBMIT_URL = `${API_BASE}/submitLetter`;
const CODE_URL = `${API_BASE}/getCode`;
const VERIFY_URL = `${API_BASE}/verifyCode`;
const STORAGE_KEY = 'letter_verified_email';
const DRAFT_EMAIL_KEY = 'letter_email_draft';
const DRAFT_SENT_KEY = 'letter_code_sent';
const AGREED_KEY = 'letter_agreed';
const SENT_KEY = 'letter_sent';
const COOLDOWN_SEC = 60;
const MIN_CONTENT = 3;
const MAX_CONTENT = 500;
const ACTIVITY_ON = true; // 活动总开关

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// 带超时的 POST JSON 请求，避免网络挂起时界面一直卡在等待状态
async function postJson(url: string, payload: unknown, timeoutMs = 15000) {
  const ctrl = new AbortController();
  const timer = window.setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(payload),
      signal: ctrl.signal,
    });
    const data = await res.json().catch(() => ({}));
    return { ok: res.ok, data };
  } finally {
    window.clearTimeout(timer);
  }
}

function isAbortErr(err: unknown) {
  return err instanceof DOMException && err.name === 'AbortError';
}

function Email() {
  // ============ 状态 ============
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [verifiedEmail, setVerifiedEmail] = useState<string | null>(null);
  const [codeSent, setCodeSent] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [verifyError, setVerifyError] = useState('');
  const [cooldown, setCooldown] = useState(0);
  const [sendingCode, setSendingCode] = useState(false);
  const [emailError, setEmailError] = useState('');
  const [content, setContent] = useState('');
  const [contentError, setContentError] = useState('');
  const [recvEmail, setRecvEmail] = useState('');
  const [recvEmailError, setRecvEmailError] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [sendSuccess, setSendSuccess] = useState(false);
  const [showAgreement, setShowAgreement] = useState(false);
  const [agreed, setAgreed] = useState(false);

  const cooldownRef = useRef<number | null>(null);

  // ============ 初始化 ============
  useEffect(() => {
    // 1. 恢复已验证邮箱（不恢复信件内容和 code 输入）
    const savedEmail = localStorage.getItem(STORAGE_KEY);
    if (savedEmail) {
      setVerifiedEmail(savedEmail);
      setEmail(savedEmail);
    } else {
      // 未验证：从 sessionStorage 临时恢复邮箱与“已发码”草稿（关闭标签页自动清除）
      const draftEmail = sessionStorage.getItem(DRAFT_EMAIL_KEY);
      if (draftEmail) setEmail(draftEmail);
      if (sessionStorage.getItem(DRAFT_SENT_KEY) === 'true') setCodeSent(true);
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
  const emailOk = EMAIL_RE.test(email.trim());
  const codeOk = /^\d{6}$/.test(code);
  const recvOk = EMAIL_RE.test(recvEmail.trim());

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

  useEffect(() => {
    if (!recvEmail) setRecvEmailError('');
    else if (!recvOk) setRecvEmailError('收件人邮箱格式不正确');
    else setRecvEmailError('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recvEmail]);

  // ============ 按钮可用态 ============
  const canSend =
    ACTIVITY_ON &&
    !!verifiedEmail &&
    emailOk &&
    recvOk &&
    contentOk &&
    agreed &&
    !isSending &&
    !sendSuccess;

  // ============ 获取验证码（真实 POST /getCode，验证码通过邮件下发） ============
  const handleSendCode = async () => {
    if (cooldown > 0 || verifiedEmail || sendingCode) return;
    if (!emailOk) return;
    setSendingCode(true);

    try {
      const { ok, data } = await postJson(CODE_URL, { email: email.trim() });
      if (ok && data.code === 0) {
        // 仅代表验证码邮件已发出，等待用户填写并通过 /verifyCode 校验，此时并未验证身份
        setCodeSent(true);
        setCode('');
        setVerifyError('');
        sessionStorage.setItem(DRAFT_EMAIL_KEY, email.trim());
        sessionStorage.setItem(DRAFT_SENT_KEY, 'true');
      } else {
        // 发送失败：不置待填码
        alert(data.msg || '验证码发送失败，请稍后重试');
        return;
      }
    } catch (err) {
      console.warn('getCode 请求失败:', err);
      alert(isAbortErr(err) ? '请求超时，请检查网络后重试' : '网络异常，验证码发送失败，请稍后重试');
      return;
    } finally {
      setSendingCode(false);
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

  // ============ 校验验证码（比对通过后才算身份验证，解锁表单） ============
  const handleVerify = async () => {
    if (verifiedEmail || verifying || !codeSent) return;
    if (!emailOk) return;
    if (!codeOk) {
      setVerifyError('请输入邮件中的 6 位数字验证码');
      return;
    }
    setVerifying(true);
    setVerifyError('');
    try {
      const { ok, data } = await postJson(VERIFY_URL, { email: email.trim(), code });
      if (ok && data.code === 0) {
        setVerifiedEmail(email.trim());
        localStorage.setItem(STORAGE_KEY, email.trim());
        sessionStorage.removeItem(DRAFT_EMAIL_KEY);
        sessionStorage.removeItem(DRAFT_SENT_KEY);
      } else {
        setVerifyError(data.msg || '验证失败，请重试');
      }
    } catch (err) {
      setVerifyError(isAbortErr(err) ? '请求超时，请检查网络后重试' : '网络异常，验证失败，请稍后重试');
    } finally {
      setVerifying(false);
    }
  };

  const handleLogout = () => {
    setVerifiedEmail(null);
    setCodeSent(false);
    setEmail('');
    setCode('');
    setVerifyError('');
    localStorage.removeItem(STORAGE_KEY);
    sessionStorage.removeItem(DRAFT_EMAIL_KEY);
    sessionStorage.removeItem(DRAFT_SENT_KEY);
    if (cooldownRef.current) {
      window.clearInterval(cooldownRef.current);
      cooldownRef.current = null;
    }
    setCooldown(0);
  };

  // ============ 重置表单 ============
  const handleReset = () => {
    setEmail('');
    setCode('');
    setVerifiedEmail(null);
    setCodeSent(false);
    setVerifyError('');
    setEmailError('');
    setContent('');
    setContentError('');
    setRecvEmail('');
    setRecvEmailError('');
    setAgreed(false);
    setSendSuccess(false);
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem(AGREED_KEY);
    localStorage.removeItem(SENT_KEY);
    sessionStorage.removeItem(DRAFT_EMAIL_KEY);
    sessionStorage.removeItem(DRAFT_SENT_KEY);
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
      const { data } = await postJson(SUBMIT_URL, { email: verifiedEmail, code, content, recvEmail: recvEmail.trim() });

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
    } catch (err) {
      alert(isAbortErr(err) ? '请求超时，请检查网络后重试' : '网络异常，请稍后重试');
    } finally {
      setIsSending(false);
    }
  };

  // ============ 渲染 ============
  const maskEmail = (e: string) => {
    const [name, domain] = e.split('@');
    if (!domain) return e;
    const head = name.slice(0, 2);
    return `${head}***@${domain}`;
  };
  const locked = ACTIVITY_ON && !verifiedEmail;
  const isVerified = !!verifiedEmail;
  const emailLocked = isVerified || codeSent;

  return (
    <div className="min-h-screen bg-[#F8F9FA] text-foreground p-3 sm:p-8 relative overflow-hidden">
      <CloudDecoration />
      <div className="absolute top-0 left-0 right-0 h-1.5 bg-gradient-to-r from-transparent via-primary/50 to-transparent" />
      <div className="absolute bottom-0 left-0 right-0 h-1 bg-gradient-to-r from-transparent via-secondary/30 to-transparent" />

      <div className="relative z-10">
        <Link to="/" className="inline-flex items-center gap-2 mb-5 sm:mb-8 text-muted-foreground hover:text-primary transition-colors group">
          <svg className="w-4 h-4 transform group-hover:-translate-x-1 transition-transform" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
          </svg>
          返回首页
        </Link>

        <div className="text-center mb-6 sm:mb-10 animate-fade-in">
          <div className="inline-flex items-center gap-3 mb-3">
            <div className="w-10 h-0.5 bg-gradient-to-r from-transparent to-secondary" />
            <span className="text-secondary text-sm tracking-widest">特别的人</span>
            <div className="w-10 h-0.5 bg-gradient-to-l from-transparent to-secondary" />
          </div>
          <h1 className="text-2xl sm:text-4xl md:text-5xl font-bold text-foreground font-serif">一封匿名信</h1>
          <p className="text-muted-foreground mt-2 text-sm sm:text-base">
            如果<span className="text-primary font-bold text-base sm:text-lg drop-shadow-sm">只有一封信</span> 你会写给谁
            <span className="inline-block ml-1 sm:ml-3 px-2 py-0.5 text-xs bg-primary/10 text-primary rounded-full align-middle">一人限发一封</span>
          </p>
        </div>

        <div className="max-w-2xl mx-auto space-y-4 sm:space-y-6">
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
              {/* 邮箱 + 验证码 */}
              <div className="bg-white rounded-xl p-4 sm:p-6 shadow-sm animate-fade-in">
                <div className="space-y-4">
                  <div>
                    <label className="block text-base sm:text-lg font-semibold text-primary mb-1.5">你的邮箱</label>
                    <p className="text-xs text-muted-foreground mb-2 leading-relaxed">
                      该邮箱仅用于本人身份验证、接收登录验证码；发出的是匿名信，不会对外暴露你的邮箱。
                    </p>
                    <input
                      type="email"
                      value={email}
                      disabled={emailLocked}
                      onChange={(e) => { setEmail(e.target.value); setVerifyError(''); }}
                      onBlur={() => {
                        if (email && !emailOk) alert('邮箱格式不正确');
                      }}
                      className={`w-full min-h-[48px] p-3 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/50 touch-manipulation ${emailLocked ? 'bg-muted text-muted-foreground cursor-not-allowed' : 'border-border'} ${emailError && !emailLocked ? 'border-red-500' : ''}`}
                      placeholder="请输入本人邮箱，用于接收验证码"
                    />
                    {emailError && !emailLocked && <p className="text-red-500 text-xs mt-1">{emailError}</p>}
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-2">验证码</label>
                    <p className="text-xs text-muted-foreground mb-2 leading-relaxed">填写邮件中的 6 位数字验证码，验证通过后才能写信。</p>
                    <div className="flex flex-col sm:flex-row gap-3">
                      <input
                        type="text"
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        maxLength={6}
                        value={code}
                        disabled={isVerified}
                        onChange={(e) => { setCode(e.target.value.replace(/\D/g, '').slice(0, 6)); setVerifyError(''); }}
                        className={`flex-1 min-h-[48px] p-3 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/50 touch-manipulation ${isVerified ? 'bg-muted text-muted-foreground cursor-not-allowed' : 'border-border'}`}
                        placeholder="查看邮件，输入 6 位验证码"
                      />
                      {isVerified ? (
                        <button
                          type="button"
                          disabled
                          className="min-h-[48px] px-4 py-3 rounded-lg text-sm whitespace-nowrap transition-colors touch-manipulation bg-muted text-muted-foreground cursor-not-allowed"
                        >
                          已验证
                        </button>
                      ) : codeSent ? (
                        <button
                          type="button"
                          onClick={handleVerify}
                          disabled={verifying || !codeOk}
                          className={`min-h-[48px] px-4 py-3 rounded-lg text-sm whitespace-nowrap transition-colors touch-manipulation ${
                            verifying || !codeOk
                              ? 'bg-muted text-muted-foreground cursor-not-allowed'
                              : 'bg-primary text-white hover:bg-primary/90'
                          }`}
                        >
                          {verifying ? '验证中…' : '验 证'}
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={handleSendCode}
                          disabled={sendingCode || !emailOk || cooldown > 0}
                          className={`min-h-[48px] px-4 py-3 rounded-lg text-sm whitespace-nowrap transition-colors touch-manipulation ${
                            sendingCode || !emailOk || cooldown > 0
                              ? 'bg-muted text-muted-foreground cursor-not-allowed'
                              : 'bg-primary text-white hover:bg-primary/90'
                          }`}
                        >
                          {sendingCode ? '发送中…' : cooldown > 0 ? `${cooldown}s 后重发` : '获取验证码'}
                        </button>
                      )}
                    </div>
                    {verifyError && !isVerified && (
                      <p className="text-red-500 text-xs mt-1">{verifyError}</p>
                    )}
                    {codeSent && !isVerified && cooldown > 0 && (
                      <p className="text-xs text-muted-foreground mt-2">{cooldown}s 后可重新获取</p>
                    )}
                    {codeSent && !isVerified && cooldown === 0 && (
                      <button
                        type="button"
                        onClick={handleSendCode}
                        className="text-xs text-primary hover:underline mt-2"
                      >
                        重新获取验证码
                      </button>
                    )}
                  </div>
                  {verifiedEmail && (
                    <div className="flex items-center justify-between bg-green-50 border border-green-200 rounded-lg px-4 py-2">
                      <span className="text-sm text-green-700">✓ 邮箱 {maskEmail(verifiedEmail)} 已验证</span>
                      <button onClick={handleLogout} className="text-xs text-green-600 hover:underline">退出</button>
                    </div>
                  )}
                </div>
              </div>

              {/* 信件内容 */}
              <div className="bg-white rounded-xl p-4 sm:p-6 shadow-sm animate-fade-in">
                {locked && (
                  <div className="text-sm text-muted-foreground mb-3 flex items-center gap-2">
                    <span>🔒</span>
                    <span>请先完成邮箱验证</span>
                  </div>
                )}
                <div className="space-y-4">
                  <div>
                    <label className="block text-base sm:text-lg font-semibold text-primary mb-1.5">收件人邮箱</label>
                    <p className="text-xs text-muted-foreground mb-2 leading-relaxed">
                      填写你想寄给的人的邮箱；信件匿名发出，对方看不到你的邮箱。
                    </p>
                    <input
                      type="email"
                      value={recvEmail}
                      disabled={locked}
                      onChange={(e) => setRecvEmail(e.target.value)}
                      className={`w-full min-h-[48px] p-3 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/50 touch-manipulation ${locked ? 'bg-muted text-muted-foreground cursor-not-allowed' : 'border-border'} ${recvEmailError && !locked ? 'border-red-500' : ''}`}
                      placeholder="请输入收件人邮箱"
                    />
                    {recvEmailError && !locked && <p className="text-red-500 text-xs mt-1">{recvEmailError}</p>}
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
                      className={`w-full p-3 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/50 min-h-[180px] resize-none touch-manipulation ${
                        contentError && contentLen > 0 ? 'border-red-500' : 'border-border'
                      } ${locked ? 'bg-muted text-muted-foreground cursor-not-allowed' : ''}`}
                      placeholder={locked ? '请先完成邮箱验证' : '在这里写下你的心声...'}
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
              <div className="bg-white rounded-xl p-4 sm:p-6 shadow-sm animate-fade-in">
                <label className="flex items-start gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={agreed}
                    onChange={(e) => {
                      setAgreed(e.target.checked);
                      if (e.target.checked) localStorage.setItem(AGREED_KEY, 'true');
                      else localStorage.removeItem(AGREED_KEY);
                    }}
                    className="mt-1 w-4 h-4 rounded border-border text-primary focus:ring-primary touch-manipulation"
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
                  className={`w-full sm:w-auto min-h-[52px] px-10 py-4 rounded-full font-bold transition-colors tracking-widest touch-manipulation ${
                    canSend
                      ? 'bg-primary text-white hover:bg-primary/90 shadow-lg shadow-primary/25'
                      : 'bg-muted text-muted-foreground cursor-not-allowed'
                  }`}
                >
                  {isSending ? '寄出中...' : '寄 出 信 件'}
                </button>
              </div>

              <footer className="text-center text-xs text-muted-foreground leading-relaxed pt-2 pb-4">
                信件仅通过邮箱投递 · 不记录额外身份信息<br/>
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
                      <p>1.3 您理解，本服务的"匿名"特性指技术层面对外隐去您的身份标识，Tsiwy后台将留存您提交的邮箱、信件内容，留存信息仅用于违规内容核查、固定违规证据，不会用于其他无关用途；该匿名特性不能免除您作为信息内容发布者应承担的全部法律责任。</p>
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
