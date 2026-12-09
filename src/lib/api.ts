import axios from 'axios';

// 云函数调用封装
export const callCloudFunction = async (name: string, data: any) => {
  try {
    // 注意：在实际生产环境中，需要通过后端服务来获取access_token
    // 这里只是演示，实际使用时需要修改
    const response = await axios.post(
      `https://api.weixin.qq.com/tcb/invokecloudfunction?access_token=YOUR_ACCESS_TOKEN&env=cloud1-6gz7e6i1c2c035e9&name=${name}`,
      data
    );
    return response.data;
  } catch (error) {
    console.error('云函数调用失败:', error);
    throw error;
  }
};

// 本地模拟云函数调用（开发环境使用）
export const mockCloudFunction = async (name: string, data: any) => {
  // 模拟云函数返回
  switch (name) {
    case 'login':
      return {
        success: true,
        data: {
          _id: 'mock_user_id',
          _openid: 'mock_openid',
          nickname: '测试用户',
          avatar: 'https://via.placeholder.com/100',
          createTime: Date.now()
        }
      };
    case 'drawFortune':
      const fortuneOptions = [
        { id: 1, type: '上上签', title: '脱单有望', content: '桃花运爆棚，脱单有望！新的一年，爱情事业双丰收，单身狗要翻身啦！' },
        { id: 2, type: '上上签', title: '暴富预定', content: '钱包鼓鼓！今年暴富预定，数钱数到手软，躺平也能赢！' },
        { id: 3, type: '上上签', title: '升职加薪', content: '事业起飞，升职加薪！老板器重你，同事羡慕你，打工人的春天来啦！' },
        { id: 4, type: '大吉', title: '欧气爆棚', content: '万事顺遂，烦恼拜拜！想啥来啥，许啥中啥，欧气爆棚的一年！' },
        { id: 5, type: '上上签', title: '发际线稳', content: '身体健康，吃嘛嘛香！熬夜不秃头，脱发不焦虑，发际线稳如泰山！' },
        { id: 6, type: '大吉', title: '财富自由', content: '副业搞起，睡后收入！搞钱小能手，理财小天才，早日实现财富自由！' },
        { id: 7, type: '上上签', title: '欧皇就是你', content: '运气爆棚，锦鲤附体！抽奖必中，考试必过，游戏必赢，欧皇就是你！' },
        { id: 8, type: '大吉', title: '烦恼清零', content: '快乐加倍，烦恼清零！每天笑嘻嘻，心情美滋滋，快乐常驻人间！' },
        { id: 9, type: '上上签', title: '好运连连', content: '好运连连，喜事连连！好事成双，烦恼成对，今年就是你的主场！' },
        { id: 10, type: '大吉', title: '愿望成真', content: '心想事成，所愿皆得！许下的愿望都实现，吹过的牛皮都成真，梦想照进现实！' },
        { id: 11, type: '中签', title: '稳中求进', content: '今年宜稳不宜躁，脚踏实地走好每一步，慢就是快！' },
        { id: 12, type: '中签', title: '缘分未到', content: '感情的事急不来，做好自己，对的人会在对的时间出现。' },
        { id: 13, type: '中签', title: '劳逸结合', content: '工作重要，身体更重要！别等累垮了才想起休息。' },
        { id: 14, type: '中签', title: '三思后行', content: '今年决策要谨慎，尤其是投资和换工作，多听老人言。' },
        { id: 15, type: '中签', title: '贵人相助', content: '遇到困难别硬扛，身边有人愿意帮你，开口问问！' }
      ];
      const randomIndex = Math.floor(Math.random() * fortuneOptions.length);
      const selectedFortune = fortuneOptions[randomIndex];
      return {
        success: true,
        data: {
          _id: 'mock_fortune_id',
          _openid: 'mock_openid',
          type: selectedFortune.type,
          title: selectedFortune.title,
          content: selectedFortune.content,
          createTime: Date.now()
        }
      };
    case 'sendEmail':
      return {
        success: true,
        data: {
          _id: 'mock_email_id',
          _openid: 'mock_openid',
          email: data.email,
          subject: data.subject || '一封匿名信',
          content: '请接收属于你的【一封匿名信】',
          messageId: 'mock_message_id',
          createTime: Date.now()
        }
      };
    case 'ledger':
      switch (data.action) {
        case 'getRecords':
          return {
            success: true,
            data: {
              records: [],
              initialAmount: 0
            }
          };
        case 'addRecord':
          return {
            success: true,
            data: {
              _id: 'mock_ledger_id',
              _openid: 'mock_openid',
              ...data.data,
              time: new Date(data.data.time || Date.now()),
              userProvidedTime: !!data.data.time,
              createTime: Date.now()
            }
          };
        case 'deleteRecord':
          return {
            success: true,
            data: { id: data.data.id }
          };
        case 'setInitialAmount':
          return {
            success: true,
            data: { initialAmount: data.data.amount }
          };
        case 'clearAll':
          return {
            success: true,
            data: { message: '所有记录已清空' }
          };
        default:
          return {
            success: false,
            error: '未知操作'
          };
      }
    default:
      return {
        success: false,
        error: 'Unknown function'
      };
  }
};