import { Link } from 'react-router-dom';
import { useState, useEffect, useRef } from 'react';
import { CloudDecoration } from '@/components/decorations/CloudDecoration';
import { Camera, Plus, Trash2, Trash, BookOpen } from 'lucide-react';

type LevelKey = 'medium' | 'family' | 'hard';

interface StoredRecord {
  id: string;
  level: LevelKey;
  tasks: boolean[];
  note: string;
  images: string[]; // dataURLs
  timestamp: number;
  feedback?: string;
}

// 12 条反馈词，不重复
const feedbackTexts = [
  "照片存档成功，留住这一刻的年味。",
  "这份新年瞬间，已经妥善保存在本地啦。",
  "存下画面，以后回看也是温暖回忆。",
  "很好，年味有图为证。",
  "记录完成，把这份欢喜保存下来。",
  "定格此刻暖意，属于你的新年记忆已收好。",
  "一张照片，锁住一段新年的温柔时光。",
  "年味的碎片，已经帮你妥善存放。",
  "记下这一幕热闹，岁岁都能回味。",
  "温暖画面已存档，新年欢喜长存。",
  "把当下的烟火，留在浏览器里慢慢回味。",
  "又多了一份可以回味的新年小故事。",
];

function shouldGiveFeedback(savedCount: number): boolean {
  // 第 1-5 次都给；第 6 次起每 3 次给一个（6,9,12,15,18,21,24...）
  if (savedCount <= 5) return true;
  return savedCount % 3 === 0;
}

function getNextFeedback(): string {
  // 从 12 条里依次取，不重复；用完循环
  const usedStr = localStorage.getItem('challengeFeedbackUsed') || '';
  const used = usedStr ? usedStr.split(',').map(Number).filter(n => !isNaN(n)) : [];
  const available = feedbackTexts
    .map((_, i) => i)
    .filter(i => !used.includes(i));
  let idx: number;
  if (available.length === 0) {
    // 用完了，重置
    localStorage.setItem('challengeFeedbackUsed', '');
    idx = Math.floor(Math.random() * feedbackTexts.length);
  } else {
    idx = available[0];
  }
  const newUsed = [...used, idx];
  localStorage.setItem('challengeFeedbackUsed', newUsed.join(','));
  return feedbackTexts[idx];
}

const levels: Record<LevelKey, { title: string; desc: string; label: string }> = {
  medium: { title: '静心独造', desc: '一个人慢慢做，安安静静造年味', label: '静心独造' },
  family: { title: '阖家同乐', desc: '全家人一起参与，热热闹闹过大年', label: '阖家同乐' },
  hard: { title: '年味终极挑战', desc: '硬核玩法，挑战最有年味的新年', label: '终极挑战' },
};

const levelTasks: Record<LevelKey, string[]> = {
  medium: [
    '提笔手写多张福字，挑选最喜欢的一张贴在屋里',
    '手写多张祝福小纸条，悄悄藏在家人能偶然发现的地方',
    '静下心，单独给长辈录制一段走心、完整的拜年语音',
    '搭配零食、水果、小彩灯，布置一张氛围感新年茶几',
    '挑选几种全家爱吃的零食糖果，分装成小份新年礼包',
    '拍下家里从白天到夜晚不同时刻的年味画面，做成照片合集',
    '煮一锅热乎的甜汤，备好随时可以端给家人',
    '整理自己的喜欢的欢快歌单，设置成家里新年背景音乐',
    '收拾窗边位置，摆上鲜花、年桔或者小摆件，打造一处温暖小角落',
  ],
  family: [
    '全家一起商量春联、福字摆放位置，分工动手张贴',
    '开启家庭夸夸会，轮流说出每位家人这一年值得肯定的闪光点',
    '喜庆歌曲接歌大赛，接不上的小惩罚：现场说一句吉祥祝福',
    '拍摄两套全家福：一张端正正式款，一张放飞自我的搞怪款',
    '轮流分享：每个人讲讲小时候记忆里，最难忘的过年场景',
    '家庭心愿盲盒：每人写下一句心愿祝福，匿名互相抽取阅读',
    '全员一起商量年夜饭摆盘，一起搭配菜品、装饰餐桌',
    '合拍一条家庭祝福短片，家里每个人都出镜送上一句新年祝福',
    '集体一起打扫家里，分工大扫除，辞旧迎新',
  ],
  hard: [
    '策划一场小型家庭除夕晚会，分配节目：唱歌、讲笑话、才艺表演，全员上台',
    '手工自制全套春联、福字、窗花，不买成品，从裁纸、写字到张贴全部自己完成',
    '策划一场家庭新春游园会，自己设计多个小游戏，准备糖果、零食当做奖品',
    '共同复刻一道家里失传很久的老式过年传统吃食，一起查做法、尝试制作',
    '制作一本实体家庭新年纪念册，收集全家福、手写寄语、新年趣事，装订留存',
    '拍摄一整条家庭新年vlog，从备年货、大扫除、做年夜饭到守岁，全程记录剪辑',
    '自制一套家庭新年灯谜，写在红纸条上，挂满家里，组织一场灯谜大会',
    '全员分工筹备年货清单，一起出门采购年货，商量挑选每一样年货',
  ],
};

const STORAGE_KEY = 'newYearChallengeRecords';
const MAX_IMAGES = 3;
const MAX_IMAGE_SIZE = 10 * 1024 * 1024; // 10MB

function loadRecords(): StoredRecord[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    return JSON.parse(raw);
  } catch {
    return [];
  }
}

function saveRecords(records: StoredRecord[]) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
}

function Challenge() {
  const [checkedMap, setCheckedMap] = useState<Record<LevelKey, boolean[]>>({
    medium: levelTasks.medium.map(() => false),
    family: levelTasks.family.map(() => false),
    hard: levelTasks.hard.map(() => false),
  });
  const [note, setNote] = useState('');
  const [images, setImages] = useState<string[]>([]);
  const [records, setRecords] = useState<StoredRecord[]>(loadRecords());
  const [showArchives, setShowArchives] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [imageError, setImageError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  const toggleTask = (level: LevelKey, idx: number) => {
    setCheckedMap(prev => {
      const next = { ...prev };
      next[level] = [...next[level]];
      next[level][idx] = !next[level][idx];
      return next;
    });
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    setImageError(null);

    const remainingSlots = MAX_IMAGES - images.length;
    const fileList = Array.from(files).slice(0, remainingSlots);

    if (fileList.length === 0) {
      setImageError(`最多上传 ${MAX_IMAGES} 张图片`);
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    const validTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
    const readers: Promise<string>[] = [];

    for (const file of fileList) {
      if (!validTypes.includes(file.type)) {
        setImageError('仅支持 jpg / jpeg / png / webp 格式');
        if (fileInputRef.current) fileInputRef.current.value = '';
        return;
      }
      if (file.size > MAX_IMAGE_SIZE) {
        setImageError('单张图片不能超过 10MB');
        if (fileInputRef.current) fileInputRef.current.value = '';
        return;
      }
      readers.push(new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result as string);
        reader.onerror = reject;
        reader.readAsDataURL(file);
      }));
    }

    Promise.all(readers).then(results => {
      setImages(prev => [...prev, ...results]);
    });

    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const removeImage = (idx: number) => {
    setImages(prev => prev.filter((_, i) => i !== idx));
  };

  const allChecked: boolean[] = [];
  const levelKeyOfAll: LevelKey[] = [];
  (Object.keys(checkedMap) as LevelKey[]).forEach(key => {
    checkedMap[key].forEach((done, i) => {
      allChecked.push(done);
      levelKeyOfAll.push(key);
    });
  });

  const handleSave = () => {
    const recordTasks: boolean[] = [];
    const recordLevelKeys: LevelKey[] = [];
    (Object.keys(checkedMap) as LevelKey[]).forEach(key => {
      checkedMap[key].forEach((done, i) => {
        recordTasks.push(done);
        recordLevelKeys.push(key);
      });
    });
    const firstCompleted = (Object.keys(checkedMap) as LevelKey[]).find(k => checkedMap[k].some(Boolean)) || 'medium';

    // 存档序号：保存前有 N 条，新记录是第 N+1 条
    const savedCount = records.length + 1;
    const giveFeedback = shouldGiveFeedback(savedCount);
    const feedback = giveFeedback ? getNextFeedback() : undefined;

    const record: StoredRecord = {
      id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      level: firstCompleted,
      tasks: recordTasks,
      note: note.trim(),
      images: [...images],
      timestamp: Date.now(),
      feedback,
    };
    const next = [record, ...records];
    setRecords(next);
    saveRecords(next);

    // 重置
    setCheckedMap({
      medium: levelTasks.medium.map(() => false),
      family: levelTasks.family.map(() => false),
      hard: levelTasks.hard.map(() => false),
    });
    setNote('');
    setImages([]);

    if (feedback) {
      setToast(feedback);
      setTimeout(() => setToast(null), 2800);
    } else {
      setToast('存档成功');
      setTimeout(() => setToast(null), 1800);
    }
  };

  const deleteRecord = (id: string) => {
    const target = records.find(r => r.id === id);
    if (target?.feedback) {
      // 把这条反馈词从已用列表里移除，让它可以再次被使用
      const idx = feedbackTexts.indexOf(target.feedback);
      if (idx !== -1) {
        const usedStr = localStorage.getItem('challengeFeedbackUsed') || '';
        const used = usedStr ? usedStr.split(',').map(Number).filter(n => !isNaN(n)) : [];
        const newUsed = used.filter(i => i !== idx);
        localStorage.setItem('challengeFeedbackUsed', newUsed.join(','));
      }
    }
    const next = records.filter(r => r.id !== id);
    setRecords(next);
    saveRecords(next);
  };

  const deleteRecordImage = (id: string, imgIdx: number) => {
    const next = records.map(r => {
      if (r.id !== id) return r;
      return { ...r, images: r.images.filter((_, i) => i !== imgIdx) };
    });
    setRecords(next);
    saveRecords(next);
  };

  const clearAll = () => {
    if (!confirm('确定要清空全部存档吗？此操作不可恢复。')) return;
    setRecords([]);
    saveRecords([]);
    localStorage.setItem('challengeFeedbackUsed', '');
  };

  const completedCount = allChecked.filter(Boolean).length;
  const totalCount = allChecked.length;

  const formatTime = (ts: number) => {
    const d = new Date(ts);
    const pad = (n: number) => n.toString().padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  };

  return (
    <div className="min-h-screen bg-background text-foreground p-4 sm:p-8 relative overflow-hidden">
      <CloudDecoration />
      <div className="absolute top-0 left-0 right-0 h-1.5 bg-gradient-to-r from-transparent via-primary/50 to-transparent" />
      <div className="absolute bottom-0 left-0 right-0 h-1 bg-gradient-to-r from-transparent via-secondary/30 to-transparent" />

      <div className="relative z-10 max-w-4xl mx-auto">
        <Link to="/" className="inline-flex items-center gap-2 mb-8 text-muted-foreground hover:text-primary transition-colors group">
          <svg className="w-4 h-4 transform group-hover:-translate-x-1 transition-transform" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
          </svg>
          返回首页
        </Link>

        <header className="text-center mb-10 animate-fade-in">
          <div className="inline-flex items-center gap-3 mb-3">
            <div className="w-10 h-0.5 bg-gradient-to-r from-transparent to-secondary" />
            <span className="text-secondary text-sm tracking-widest">亲手参与</span>
            <div className="w-10 h-0.5 bg-gradient-to-l from-transparent to-secondary" />
          </div>
          <h1 className="text-3xl sm:text-4xl md:text-5xl font-bold text-primary font-serif mb-2">新春挑战</h1>
          <p className="text-muted-foreground">三档任务都可以勾选打卡，完成的越多越有年味</p>
        </header>

        {/* 任务清单 - 三档全展开 */}
        <section className="mb-8 animate-fade-in">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-xl font-bold font-serif flex items-center">
              <span className="bg-primary/10 text-primary p-1.5 rounded-lg mr-2 text-sm">①</span>
              任务清单
            </h2>
            <span className="text-sm text-muted-foreground">
              已完成 <span className="text-primary font-bold">{completedCount}</span> / {totalCount}
            </span>
          </div>

          <div className="space-y-5">
            {(Object.keys(levels) as LevelKey[]).map(key => {
              const l = levels[key];
              const list = checkedMap[key];
              const doneInLevel = list.filter(Boolean).length;
              const levelColors: Record<LevelKey, string> = {
                medium: 'border-primary/40',
                family: 'border-secondary/50',
                hard: 'border-red-400/60',
              };
              const levelTitleColor: Record<LevelKey, string> = {
                medium: 'text-primary',
                family: 'text-secondary',
                hard: 'text-red-500',
              };
              return (
                <div key={key} className={`bg-card rounded-xl p-5 border ${levelColors[key]}`}>
                  <div className="flex items-center justify-between mb-3">
                    <h3 className={`font-bold font-serif text-lg ${levelTitleColor[key]}`}>{l.label}</h3>
                    <span className="text-xs text-muted-foreground">
                      {doneInLevel}/{list.length}
                    </span>
                  </div>
                  <div className="space-y-2.5">
                    {levelTasks[key].map((task, idx) => (
                      <label key={idx} className="flex items-start gap-3 cursor-pointer group">
                        <input
                          type="checkbox"
                          checked={list[idx]}
                          onChange={() => toggleTask(key, idx)}
                          className="mt-1 w-4 h-4 rounded border-border text-primary focus:ring-primary flex-shrink-0 cursor-pointer"
                        />
                        <span className={`text-sm leading-relaxed transition-colors ${
                          list[idx] ? 'text-muted-foreground line-through' : 'text-foreground group-hover:text-primary'
                        }`}>
                          {task}
                        </span>
                      </label>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* 备注 + 图片 */}
        <section className="mb-8 animate-fade-in">
          <h2 className="text-xl font-bold mb-4 font-serif flex items-center">
            <span className="bg-primary/10 text-primary p-1.5 rounded-lg mr-2 text-sm">②</span>
            备注与图片（可选）
          </h2>
          <div className="bg-card rounded-xl p-5 border border-border space-y-4">
            <div>
              <textarea
                value={note}
                onChange={e => setNote(e.target.value)}
                placeholder="写几句新年感受，或者记录一下今天的小细节..."
                className="w-full p-3 border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/50 min-h-[80px] resize-none text-sm bg-background"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-2 flex-wrap gap-2">
                <span className="text-sm text-muted-foreground flex items-center gap-1">
                  <Camera className="w-4 h-4" />
                  图片 {images.length}/{MAX_IMAGES}（单张最大 10MB）
                </span>
                {images.length < MAX_IMAGES && (
                  <div className="flex gap-2">
                    <button
                      onClick={() => fileInputRef.current?.click()}
                      className="text-xs px-3 py-1.5 bg-primary/10 text-primary rounded-md hover:bg-primary/20 transition-colors flex items-center gap-1"
                    >
                      <Plus className="w-3 h-3" /> 相册
                    </button>
                    <button
                      onClick={() => cameraInputRef.current?.click()}
                      className="text-xs px-3 py-1.5 bg-secondary/15 text-secondary rounded-md hover:bg-secondary/25 transition-colors flex items-center gap-1"
                    >
                      📷 拍照
                    </button>
                  </div>
                )}
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/jpg,image/png,image/webp"
                  multiple
                  onChange={handleFileSelect}
                  className="hidden"
                />
                <input
                  ref={cameraInputRef}
                  type="file"
                  accept="image/jpeg,image/jpg,image/png,image/webp"
                  capture="environment"
                  onChange={handleFileSelect}
                  className="hidden"
                />
              </div>

              {imageError && (
                <p className="text-red-500 text-xs mb-2">{imageError}</p>
              )}

              {images.length > 0 && (
                <div className="grid grid-cols-3 gap-2">
                  {images.map((src, idx) => (
                    <div key={idx} className="relative group">
                      <img src={src} className="w-full aspect-square object-cover rounded-lg border border-border" alt={`img-${idx}`} />
                      <button
                        onClick={() => removeImage(idx)}
                        className="absolute top-1 right-1 w-6 h-6 rounded-full bg-black/60 text-white opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <p className="text-xs text-muted-foreground flex items-start gap-1">
              <span>⚠️</span>
              <span>图片仅保存在本机浏览器，不会上传至网络；清除浏览器缓存、无痕访问、更换设备会丢失存档。</span>
            </p>
          </div>
        </section>

        {/* 保存 */}
        <div className="text-center mb-12">
          <button
            onClick={handleSave}
            disabled={completedCount === 0 && !note.trim() && images.length === 0}
            className={`px-8 py-3 rounded-full font-bold transition-all ${
              completedCount > 0 || note.trim() || images.length > 0
                ? 'bg-primary text-white hover:bg-primary/90 shadow-lg'
                : 'bg-muted text-muted-foreground cursor-not-allowed'
            }`}
          >
            保存打卡存档
          </button>
        </div>

        {/* 我的存档 */}
        <section className="mb-8 animate-fade-in">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-xl font-bold font-serif flex items-center">
              <BookOpen className="w-5 h-5 mr-2 text-primary" />
              我的存档 <span className="text-sm font-normal text-muted-foreground ml-1">({records.length})</span>
            </h2>
            {records.length > 0 && (
              <button
                onClick={clearAll}
                className="text-xs px-3 py-1.5 border border-red-300 text-red-500 rounded-md hover:bg-red-50 transition-colors flex items-center gap-1"
              >
                <Trash className="w-3 h-3" /> 清空全部
              </button>
            )}
          </div>

          {records.length === 0 ? (
            <div className="bg-card rounded-xl p-10 border border-border text-center text-muted-foreground">
              还没有任何存档，完成一些任务后点保存试试吧～
            </div>
          ) : (
            <div className="space-y-4">
              {records.map(record => {
                const completed = record.tasks.filter(Boolean).length;
                const total = record.tasks.length;
                return (
                  <div key={record.id} className="bg-card rounded-xl p-5 border border-border">
                    {record.feedback && (
                      <div className="mb-3 p-3 rounded-lg bg-gradient-to-r from-primary/10 to-secondary/10 border border-primary/20 text-sm text-foreground font-serif">
                        ✨ {record.feedback}
                      </div>
                    )}
                    <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-muted-foreground">
                          完成 {completed}/{total} · {formatTime(record.timestamp)}
                        </span>
                      </div>
                      <button
                        onClick={() => deleteRecord(record.id)}
                        className="text-xs text-muted-foreground hover:text-red-500 transition-colors flex items-center gap-1"
                      >
                        <Trash2 className="w-3 h-3" /> 删除
                      </button>
                    </div>

                    {completed > 0 && (
                      <div className="mb-3 space-y-2">
                        {(Object.keys(levels) as LevelKey[]).map((lv, offset) => {
                          const lvTotal = levelTasks[lv].length;
                          const lvDone = record.tasks.slice(offset * 9, offset * 9 + lvTotal).filter(Boolean).length;
                          if (lvDone === 0) return null;
                          return (
                            <div key={lv}>
                              <div className={`text-xs font-medium mb-1 ${
                                lv === 'medium' ? 'text-primary' : lv === 'family' ? 'text-secondary' : 'text-red-500'
                              }`}>
                                {levels[lv].label} ({lvDone}/{lvTotal})
                              </div>
                              <ul className="text-xs space-y-0.5 pl-2">
                                {levelTasks[lv].map((t, i) =>
                                  record.tasks[offset * 9 + i] ? <li key={i} className="text-foreground">✓ {t}</li> : null
                                )}
                              </ul>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {record.note && (
                      <div className="mb-3 p-3 bg-accent/30 rounded-lg text-sm text-foreground whitespace-pre-line">
                        {record.note}
                      </div>
                    )}

                    {record.images.length > 0 && (
                      <div className="grid grid-cols-3 gap-2">
                        {record.images.map((src, idx) => (
                          <div key={idx} className="relative group">
                            <img src={src} className="w-full aspect-square object-cover rounded-lg border border-border" alt={`record-${record.id}-${idx}`} />
                            <button
                              onClick={() => deleteRecordImage(record.id, idx)}
                              className="absolute top-1 right-1 w-6 h-6 rounded-full bg-black/60 text-white opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center"
                              title="删除这张图片"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <div className="text-center text-xs text-muted-foreground mb-12 leading-relaxed">
          如今年味日渐淡薄，试着亲手参与，创造独属于家里的年味。
        </div>

        <div className="flex justify-end pb-4">
          <p className="text-muted-foreground text-xs">By Tsiwy</p>
        </div>
      </div>

      {/* Toast */}
      {toast && (
        <div className="fixed bottom-10 left-1/2 -translate-x-1/2 z-50 animate-fade-in">
          <div className="bg-primary text-primary-foreground px-6 py-3 rounded-lg shadow-lg max-w-sm text-center text-sm">
            {toast}
          </div>
        </div>
      )}
    </div>
  );
}

export default Challenge;
