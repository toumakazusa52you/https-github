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
const COOLDOWN_SEC = 60;
const MIN_CONTENT = 3;
const MAX_CONTENT = 500;
const ACTIVITY_ON = true; // 活动总开关

// ============ 敏感词库 ============
const SENSITIVE_WORDS = [
  "傻逼","shabi","煞笔","sb","草泥马","cnm","你妈死了","nmsl",
  "去死","去死吧","杂种","废物","垃圾","约炮","招嫖","嫖娼","嫖妓",
  "婊子","荡妇","人妖","洗钱","刷单","代收货款","代开发票","开发票代",
  "换汇","包养","外挂","破解版","盗号","博彩","赌博","六合彩","私彩",
  "自杀","自残","割腕","跳楼","轻生","上吊","吞药","爆炸","炸弹",
  "炸房","雷管","恐怖袭击","纵火","持刀伤人","毒品","冰毒","大麻",
  "海洛因","K粉","摇头丸","制毒","贩毒","邪教","法轮功","全能神",
  "传销","拉人头","资金盘","虚拟币","杀猪盘","跑分","卡商","收卡",
  "出卡","对公账户","黑产","代刷","刷流水","裸聊","偷拍","私密视频",
  "代孕","卖卵","代考","答案","泄题","枪支","弹药","炸药","迷药",
  "催情药","外挂脚本","私服","穿墙","透视","稳赚","必中","回血",
  "导师带单","充值返利","红包挂","抢包挂"
];

function checkSensitive(text: string): string[] {
  const hit: string[] = [];
  for (const w of SENSITIVE_WORDS) {
    if (w && text.toLowerCase().includes(w.toLowerCase())) {
      hit.push(w);
    }
  }
  return [...new Set(hit)];
}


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
  const [confirm1, setConfirm1] = useState(false);
  const [confirm2, setConfirm2] = useState(false);
  const [confirm3, setConfirm3] = useState(false);

  const cooldownRef = useRef<number | null>(null);

  // ============ 初始化：恢复验证手机号（不恢复信件内容） ============
  useEffect(() => {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      setVerifiedPhone(saved);
      setPhone(saved);
    }
    return () => {
      if (cooldownRef.current) window.clearInterval(cooldownRef.current);
    };
  }, []);

  // ============ 校验 ============
  const phoneOk = /^\d{11}$/.test(phone);
  // 演示模式：已验证后，验证码只要填了（≥1位）就视为有效；正式环境改成 /^\d{6}$/
  const codeOk = verifiedPhone ? code.length >= 1 : /^\d{6}$/.test(code);

  const validateEmail = (v: string) => {
    if (!v) return false;
    const ok = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
    return ok;
  };

  const emailOk = validateEmail(email);

  // 单独 effect 同步错误提示（不在 render 里 setState）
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
  // 已验证：跳过 codeOk（演示模式 code 框已 disabled）；未验证时需 code 6 位
  const canSend =
    ACTIVITY_ON &&
    !!verifiedPhone &&
    (verifiedPhone ? true : codeOk) &&
    emailOk &&
    contentOk &&
    agreed &&
    confirm1 &&
    confirm2 &&
    confirm3 &&
    !isSending &&
    !sendSuccess;

  // ============ 验证码 ============
  const handleSendCode = async () => {
    if (cooldown > 0 || verifiedPhone) return;
    if (!phoneOk) return;
    setCooldown(1); // 先禁用按钮

    try {
      const res = await fetch(`${CODE_URL}?phone=${encodeURIComponent(phone)}`, {
        method: 'GET',
        headers: { Accept: 'application/json' },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.success === false) throw new Error(data.msg || '发送失败');
    } catch (err) {
      console.warn('getCode 预留接口未上线，进入演示模式:', err);
    }

    // 本地模拟验证成功（后端上线后改成真实校验）
    setVerifiedPhone(phone);
    localStorage.setItem(STORAGE_KEY, phone);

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

  // ============ 提交 ============
  const handleSend = async () => {
    if (!canSend) return;

    // 敏感词检测
    const hits = checkSensitive(content);
    if (hits.length > 0) {
      setContentError(`内容包含违规词：${hits.join('、')}，请修改后重试`);
      return;
    }

    setIsSending(true);
    try {
      const res = await fetch(SUBMIT_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ phone: verifiedPhone, code, email: email.trim(), content }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.success === false) throw new Error(data.msg || '提交失败');
      setSendSuccess(true);
    } catch (err: any) {
      alert(err.message || '提交失败，请稍后重试');
    } finally {
      setIsSending(false);
    }
  };

  const handleReset = () => {
    setSendSuccess(false);
    setEmail('');
    setContent('');
    setCode('');
    setEmailError('');
    setContentError('');
    setAgreed(false);
    setConfirm1(false);
    setConfirm2(false);
    setConfirm3(false);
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

          {/* 成功页 */}
          {ACTIVITY_ON && sendSuccess && (
            <div className="bg-white rounded-xl p-8 shadow-sm animate-fade-in text-center">
              <div className="text-5xl mb-3">🧧</div>
              <h2 className="text-xl font-bold text-primary mb-2">信件已寄出</h2>
              <p className="text-muted-foreground text-sm">它会悄悄抵达那个你想告诉的人。</p>
              <p className="text-muted-foreground text-sm mb-6">愿它被温柔阅读。</p>
              <button onClick={handleReset} className="px-6 py-3 rounded-full font-bold bg-primary text-white hover:bg-primary/90 transition-colors">
                再写一封
              </button>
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
                        // 超出 500 字禁止继续输入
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

              {/* 协议 + 确认 */}
              <div className="bg-white rounded-xl p-6 shadow-sm animate-fade-in space-y-3">
                <label className="flex items-start gap-3 cursor-pointer">
                  <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)}
                    className="mt-1 w-4 h-4 rounded border-border text-primary focus:ring-primary" />
                  <span className="text-sm leading-relaxed">
                    我已阅读、理解并同意
                    <button type="button" onClick={(e) => { e.preventDefault(); setShowAgreement(true); }}
                      className="text-primary hover:underline ml-1">
                      《匿名信函服务使用协议》
                    </button>
                  </span>
                </label>
                <label className="flex items-start gap-3 cursor-pointer">
                  <input type="checkbox" checked={confirm1} onChange={(e) => setConfirm1(e.target.checked)}
                    className="mt-1 w-4 h-4 rounded border-border text-primary focus:ring-primary" />
                  <span className="text-sm text-muted-foreground leading-relaxed">本人已阅读、理解并完全同意上述《匿名信函服务使用协议》的全部内容</span>
                </label>
                <label className="flex items-start gap-3 cursor-pointer">
                  <input type="checkbox" checked={confirm2} onChange={(e) => setConfirm2(e.target.checked)}
                    className="mt-1 w-4 h-4 rounded border-border text-primary focus:ring-primary" />
                  <span className="text-sm text-muted-foreground leading-relaxed">本人确认，将要发送的信函内容符合协议约定的保证与承诺</span>
                </label>
                <label className="flex items-start gap-3 cursor-pointer">
                  <input type="checkbox" checked={confirm3} onChange={(e) => setConfirm3(e.target.checked)}
                    className="mt-1 w-4 h-4 rounded border-border text-primary focus:ring-primary" />
                  <span className="text-sm text-muted-foreground leading-relaxed">本人理解并接受，若违反协议将独立承担一切法律后果</span>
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
              <div className="space-y-4 text-sm">
                <p className="text-muted-foreground">
                  在您（下称"用户"或"您"）使用匿名信函服务（下称"本服务"）前，请务必审慎阅读、充分理解本协议全部条款，特别是关于责任限制、用户义务及争议解决的内容。您通过勾选、点击确认等主动行为完成发送流程，即视为您已<strong>完全理解、确认同意并承诺遵守</strong>本协议的全部约定。
                </p>

                <div className="space-y-3">
                  <div>
                    <h3 className="font-semibold mb-2">第一条 服务确认与用户资格</h3>
                    <div className="space-y-2 text-muted-foreground">
                      <p>1.1 本服务为用户提供通过互联网向指定电子邮箱发送匿名信函的技术通道。服务提供方是<strong>中立的技术服务提供者</strong>。</p>
                      <p>1.2 <strong>您确认并保证</strong>：您是具有完全民事行为能力的自然人。若您不具备前述资格，请勿使用本服务。</p>
                      <p>1.3 您理解，本服务的"匿名"特性指技术层面隐去您的身份标识，这<strong>不能免除</strong>您作为信息内容发布者应承担的全部法律责任。</p>
                    </div>
                  </div>

                  <div>
                    <h3 className="font-semibold mb-2">第二条 发送者的保证与承诺（核心义务）</h3>
                    <div className="space-y-2 text-muted-foreground">
                      <p>2.1 <strong>绝对合法合规</strong>：不违反任何现行法律、法规、规章、政策及规范性文件，不涉及任何违反公序良俗的内容。</p>
                      <p>2.2 <strong>尊重他人权利</strong>：不侵犯任何第三方的知识产权、名誉权、隐私权、肖像权、商业秘密等合法权益。</p>
                      <p>2.3 <strong>内容安全</strong>：不包含任何淫秽、色情、赌博、暴力、凶杀、恐怖、歧视性或教唆犯罪的信息，亦非任何未经请求的广告、促销等垃圾信息。</p>
                      <p>2.4 <strong>责任独立承担</strong>：如因您违反上述保证或发送的内容引发任何投诉、索赔、诉讼或导致任何第三方受损，<strong>您将独立承担所有责任</strong>，并确保服务提供方免于遭受任何损害。</p>
                    </div>
                  </div>

                  <div>
                    <h3 className="font-semibold mb-2">第三条 服务提供方的角色与免责</h3>
                    <div className="space-y-2 text-muted-foreground">
                      <p>3.1 服务提供方<strong>仅提供信息存储、传输及发送的技术服务，不对用户生成的内容进行任何事前审查或修改</strong>。</p>
                      <p>3.2 基于独立判断（如收到举报、投诉或行政司法指令），服务提供方<strong>有权立即采取删除、拦截、中断服务等措施</strong>，而无需事先通知且不承担任何责任。</p>
                      <p>3.3 <strong>免责声明</strong>：对于因用户行为、不可抗力、网络状况或任何非服务提供方过错导致的服务中断、数据丢失或任何损失，服务提供方在法律允许的最大范围内不承担责任。</p>
                    </div>
                  </div>

                  <div>
                    <h3 className="font-semibold mb-2">第四条 其他</h3>
                    <div className="space-y-2 text-muted-foreground">
                      <p>4.1 本协议的订立、执行、解释及争议解决均适用中华人民共和国大陆地区法律。</p>
                      <p>4.2 因本协议产生的任何争议，双方应友好协商；协商不成的，任何一方均有权将争议提交至<strong>服务提供方所在地有管辖权的人民法院</strong>诉讼解决。</p>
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
