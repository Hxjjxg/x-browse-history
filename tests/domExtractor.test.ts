import { describe, expect, it } from 'vitest';
import { DomExtractor } from '../src/core/domReader/domExtractor';

function parseArticle(html: string): Element {
  const container = document.createElement('div');
  container.innerHTML = html.trim();
  const article = container.querySelector('article[data-testid="tweet"]');
  if (!article) throw new Error('Test fixture missing article[data-testid="tweet"]');
  return article;
}

describe('DomExtractor (2026 X DOM fixtures)', () => {
  it('extracts canonical status URL, exact <time datetime>, upgraded media, and 2026 Chinese counts', () => {
    const article = parseArticle(`
      <article data-testid="tweet">
        <div data-testid="Tweet-User-Avatar">
          <div data-testid="UserAvatar-Container-hodu382759">
            <img src="https://pbs.twimg.com/profile_images/2106428661121548288/wQemPgwj_bigger.jpg" />
          </div>
        </div>
        <div data-testid="User-Name">
          <a href="/hodu382759"><span>Charlie</span></a>
          <svg data-testid="icon-verified"></svg>
          <a href="/hodu382759"><span>@hodu382759</span></a>
        </div>
        <div data-testid="tweetText"><span>测试正文</span><img alt="🤯" src="https://abs-0.twimg.com/emoji/v2/svg/1f92f.svg" /><span>结束</span></div>
        <div data-testid="ScrollSnap-SwipeableList">
          <a href="/hodu382759/status/2134320324716224637/photo/1">
            <div data-testid="tweetPhoto">
              <img src="https://pbs.twimg.com/media/HZ6hA-6agAAvYWr?format=jpg&amp;name=medium" alt="图像" />
            </div>
          </a>
          <a href="/hodu382759/status/2134320324716224637/photo/2">
            <div data-testid="tweetPhoto">
              <img src="https://pbs.twimg.com/media/HZ6hA_AbMAA97lJ?format=jpg&amp;name=small" alt="截图说明" />
            </div>
          </a>
        </div>
        <a href="/hodu382759/status/2134320324716224637">
          <time datetime="2026-12-19T16:09:53.000Z">上午12:09 · 2026年12月20日</time>
        </a>
        <a href="/hodu382759/status/2134320324716224637/analytics">2.7万 查看</a>
        <div role="group">
          <button data-testid="reply" aria-label="22 回复。回复">22</button>
          <button data-testid="retweet" aria-label="10 次转帖。转帖">10</button>
          <button data-testid="like" aria-label="92 喜欢次数。喜欢">92</button>
          <button aria-label="Grok 操作"></button>
          <button data-testid="bookmark" aria-label="168 书签。加入书签">168</button>
        </div>
      </article>
    `);

    const tweet = DomExtractor.extractTweetFromElement(article, 'https://x.com');
    expect(tweet).not.toBeNull();
    expect(DomExtractor.extractTweetIdFast(article)).toBe(tweet!.id);
    expect(tweet!.id).toBe('2134320324716224637');
    expect(tweet!.tweetUrl).toBe('https://x.com/hodu382759/status/2134320324716224637');
    expect(tweet!.publishedAt).toBe(Date.parse('2026-12-19T16:09:53.000Z'));
    expect(tweet!.authorId).toBe('2106428661121548288');
    expect(tweet!.authorHandle).toBe('hodu382759');
    expect(tweet!.authorName).toBe('Charlie');
    expect(tweet!.isVerified).toBe(true);
    expect(tweet!.text).toBe('测试正文🤯结束');
    expect(tweet!.media).toHaveLength(2);
    expect(tweet!.media[0].url).toBe(
      'https://pbs.twimg.com/media/HZ6hA-6agAAvYWr?format=jpg&name=large'
    );
    expect(tweet!.media[1].alt).toBe('截图说明');
    expect(tweet!.replyCount).toBe(22);
    expect(tweet!.retweetCount).toBe(10);
    expect(tweet!.likeCount).toBe(92);
    expect(tweet!.bookmarkCount).toBe(168);
    expect(tweet!.viewCount).toBe(27000);
  });

  it('strips Immersive Translate overlay without corrupting original tweet text', () => {
    const article = parseArticle(`
      <article data-testid="tweet">
        <div data-testid="User-Name">
          <a href="/alice"><span>Alice</span></a>
          <a href="/alice"><span>@alice</span></a>
          <a href="/alice/status/1234567890"><time datetime="2026-12-19T12:00:00.000Z">2h</time></a>
        </div>
        <div data-testid="tweetText">
          <span>Hello world from 2026!</span>
          <font class="immersive-translate-target-wrapper"><font class="immersive-translate-target-inner">来自2026年的你好世界！</font></font>
        </div>
      </article>
    `);

    const tweet = DomExtractor.extractTweetFromElement(article, 'https://x.com');
    expect(tweet).not.toBeNull();
    expect(DomExtractor.extractTweetIdFast(article)).toBe(tweet!.id);
    expect(tweet!.text).toBe('Hello world from 2026!');
  });

  it('filters 2026 Chinese and English ads but does not filter normal tweets mentioning "广告"', () => {
    const adArticle = parseArticle(`
      <article data-testid="tweet">
        <div data-testid="User-Name">
          <a href="/tripoai"><span>Tripo</span></a>
          <a href="/tripoai"><span>@tripoai</span></a>
        </div>
        <div><span>广告</span></div>
        <div data-testid="tweetText"><span>Buy our 3D tool</span></div>
      </article>
    `);
    expect(DomExtractor.isAdvertisement(adArticle)).toBe(true);
    expect(DomExtractor.extractTweetFromElement(adArticle)).toBeNull();

    const normalArticle = parseArticle(`
      <article data-testid="tweet">
        <div data-testid="User-Name">
          <a href="/bob"><span>Bob</span></a>
          <a href="/bob"><span>@bob</span></a>
          <a href="/bob/status/999888777"><time datetime="2026-12-19T10:00:00.000Z">3h</time></a>
        </div>
        <div data-testid="tweetText"><span>我觉得这个</span><span>广告</span><span>太烦人了</span></div>
      </article>
    `);
    expect(DomExtractor.isAdvertisement(normalArticle)).toBe(false);
    const extracted = DomExtractor.extractTweetFromElement(normalArticle);
    expect(extracted?.id).toBe('999888777');
    expect(extracted?.text).toBe('我觉得这个广告太烦人了');
  });

  it('separates main tweet from embedded quoted tweet and handles unlike/unretweet buttons', () => {
    const article = parseArticle(`
      <article data-testid="tweet">
        <div data-testid="Tweet-User-Avatar">
          <img src="https://pbs.twimg.com/profile_images/111/main_normal.jpg" />
        </div>
        <div data-testid="User-Name">
          <a href="/mainuser"><span>Main User</span></a>
          <a href="/mainuser"><span>@mainuser</span></a>
          <a href="/mainuser/status/555555"><time datetime="2026-12-19T15:00:00.000Z">1h</time></a>
        </div>
        <div data-testid="tweetText"><span>Great point here!</span></div>
        <div role="link" tabindex="0">
          <div data-testid="User-Name">
            <span>Quoted Author</span>
            <span>@quotedauthor</span>
          </div>
          <a href="/quotedauthor/status/444444"><time datetime="2026-12-18T08:00:00.000Z">1d</time></a>
          <div data-testid="tweetText"><span>Original quoted message</span></div>
        </div>
        <div role="group">
          <button data-testid="unretweet" aria-label="1.2K reposts. Reposted">1.2K</button>
          <button data-testid="unlike" aria-label="3.5K likes. Liked">3.5K</button>
        </div>
      </article>
    `);

    const tweet = DomExtractor.extractTweetFromElement(article, 'https://x.com');
    expect(tweet).not.toBeNull();
    expect(DomExtractor.extractTweetIdFast(article)).toBe(tweet!.id);
    expect(tweet!.id).toBe('555555');
    expect(tweet!.authorHandle).toBe('mainuser');
    expect(tweet!.authorAvatarUrl).toBe('https://pbs.twimg.com/profile_images/111/main_bigger.jpg');
    expect(tweet!.text).toBe('Great point here!');
    expect(tweet!.retweetCount).toBe(1200);
    expect(tweet!.likeCount).toBe(3500);
    expect(tweet!.quotedTweet).toEqual({
      authorName: 'Quoted Author',
      authorHandle: 'quotedauthor',
      text: 'Original quoted message',
      url: 'https://x.com/quotedauthor/status/444444',
      publishedAt: Date.parse('2026-12-18T08:00:00.000Z'),
    });
  });

  it('extracts X Longform Article content via twitterArticleReadView', () => {
    const article = parseArticle(`
      <article data-testid="tweet">
        <div data-testid="User-Name">
          <a href="/writer"><span>Writer</span></a>
          <a href="/writer/status/777777"><time datetime="2026-12-19T09:00:00.000Z">5h</time></a>
        </div>
        <div data-testid="twitterArticleReadView">
          <div data-testid="twitter-article-title">Deep Dive into 2026 X</div>
          <span data-text="true">Paragraph one.</span>
          <span data-text="true">Paragraph two.</span>
        </div>
      </article>
    `);

    const tweet = DomExtractor.extractTweetFromElement(article, 'https://x.com');
    expect(tweet).not.toBeNull();
    expect(DomExtractor.extractTweetIdFast(article)).toBe(tweet!.id);
    expect(tweet!.isLongform).toBe(true);
    expect(tweet!.isArticle).toBe(true);
    expect(tweet!.articleTitle).toBe('Deep Dive into 2026 X');
    expect(tweet!.text).toBe('Deep Dive into 2026 X\n\nParagraph one.\n\nParagraph two.');
  });

  it('extracts 2026 X Article preview cards both WITH and WITHOUT cover image, plus group bookmark count', () => {
    const withCover = parseArticle(`
      <article data-testid="tweet">
        <div data-testid="Tweet-User-Avatar">
          <div data-testid="UserAvatar-Container-mylifcc">
            <img src="https://pbs.twimg.com/profile_images/2034239213487681536/2gjQXlXx_bigger.jpg" />
          </div>
        </div>
        <div data-testid="User-Name">
          <a href="/mylifcc"><span>lifcc</span></a>
          <a href="/mylifcc"><span>@mylifcc</span></a>
          <a href="/mylifcc/status/2115713700674064579"><time datetime="2026-10-29T07:53:48.000Z">10月29日</time></a>
        </div>
        <div>
          <div data-testid="article-cover-image">
            <img alt="文章封面图片" src="https://pbs.twimg.com/media/HVxu2NiaEAAu1rL?format=jpg&amp;name=900x900" />
            <div aria-label="文章" role="img"><span>文章</span></div>
          </div>
          <div>
            <div><div dir="auto"><span>别再盲目堆砌多 Agent 了</span></div></div>
            <div dir="auto"><span>过去一年里，AI 工程圈几乎达成了一种“政治正确”...</span></div>
          </div>
        </div>
        <div aria-label="7 回复、28 次转帖、128 喜欢、236 书签" role="group">
          <button data-testid="reply" aria-label="7 回复。回复">7</button>
          <button data-testid="retweet" aria-label="28 次转帖。转帖">28</button>
          <button data-testid="like" aria-label="128 喜欢次数。喜欢">128</button>
          <button data-testid="bookmark" aria-label="书签"></button>
        </div>
      </article>
    `);

    const parsedCover = DomExtractor.extractTweetFromElement(withCover, 'https://x.com');
    expect(parsedCover).not.toBeNull();
    expect(parsedCover!.isArticle).toBe(true);
    expect(parsedCover!.articleTitle).toBe('别再盲目堆砌多 Agent 了');
    expect(parsedCover!.text).toContain('别再盲目堆砌多 Agent 了');
    expect(parsedCover!.text).toContain('过去一年里，AI 工程圈');
    expect(parsedCover!.media).toHaveLength(1);
    expect(parsedCover!.media[0].url).toBe(
      'https://pbs.twimg.com/media/HVxu2NiaEAAu1rL?format=jpg&name=large'
    );
    expect(parsedCover!.bookmarkCount).toBe(236);

    const withoutCover = parseArticle(`
      <article data-testid="tweet">
        <div data-testid="User-Name">
          <a href="/mylifcc"><span>lifcc</span></a>
          <a href="/mylifcc"><span>@mylifcc</span></a>
          <a href="/mylifcc/status/2101886982712697262"><time datetime="2026-09-21T04:11:22.000Z">9月21日</time></a>
        </div>
        <div>
          <div>
            <div>
              <div><div aria-label="文章" role="img"><span>文章</span></div></div>
              <div dir="auto"><span>Anthropic 比 OpenAI 贵了 1130 亿美元，这笔估值账怎么算？</span></div>
            </div>
            <div dir="auto"><span>做 Claude 的公司，估值比做 ChatGPT 的公司还高？...</span></div>
          </div>
        </div>
        <div aria-label="10 回复、6 次转帖、8 喜欢、6 书签" role="group">
          <button data-testid="reply" aria-label="10 回复。回复">10</button>
          <button data-testid="retweet" aria-label="6 次转帖。转帖">6</button>
          <button data-testid="like" aria-label="8 喜欢次数。喜欢">8</button>
          <button data-testid="bookmark" aria-label="书签"></button>
        </div>
      </article>
    `);

    const parsedNoCover = DomExtractor.extractTweetFromElement(withoutCover, 'https://x.com');
    expect(parsedNoCover).not.toBeNull();
    expect(parsedNoCover!.id).toBe('2101886982712697262');
    expect(parsedNoCover!.isArticle).toBe(true);
    expect(parsedNoCover!.articleTitle).toBe(
      'Anthropic 比 OpenAI 贵了 1130 亿美元，这笔估值账怎么算？'
    );
    expect(parsedNoCover!.text).toContain('做 Claude 的公司，估值比做 ChatGPT 的公司还高？');
    expect(parsedNoCover!.bookmarkCount).toBe(6);
  });
});
