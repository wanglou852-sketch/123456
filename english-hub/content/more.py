"""Additional original test material. The first option is the key before shuffling."""
def passage(text,lines):
    items=[]
    for line in lines.strip().splitlines():
        q,a,b,c,d,why=line.split('|')
        items.append((q,[a,b,c,d],'A',why))
    assert len(items)==5
    return text,items
readings=[
passage("""At West Lake College, students who wanted to borrow a bicycle for the day used to sign a form in the sports office. The bicycles were free, yet there were usually several left at noon. When the college announced a plan to buy ten more, a student named Wen asked a simple question. Had anyone counted the students who wanted a bicycle but went away without one?

For a week, Wen stood outside the office from eight to ten each morning. She saw a queue form at eight thirty, just before the first class. Several people looked at their watches and left. Later there were few visitors. Signing a form took less than a minute, but only one person could do it at a time.

Wen suggested putting the forms on a long table outside the office. Students could now fill them in together while waiting for their keys. The following week, almost all the bicycles were out by nine.

Before buying more bicycles, the college decided to try another small change. Students who needed a bicycle only in the morning could return the key at lunch. This would give others a chance to ride in the afternoon. Wen agreed to count again, this time at a different hour.""",
"""What was the college planning to do at first?|Buy more bicycles.|Charge a small fee.|Close the office at noon.|Move the sports office.|首段提到添购十辆车。
Why did some students leave the queue?|They were short of time.|They had lost their keys.|There were no forms.|All bicycles had been taken.|看表离开，且临近上课，说明时间紧。
What was the benefit of the long table?|Several students could write at once.|Students could choose better keys.|No form was needed.|It was closer to class.|第三段 together 对应同时填写。
What does “This” in the last paragraph refer to?|Returning keys at lunchtime.|Buying ten bicycles.|Changing the price.|Opening the office earlier.|指上句午间还钥匙的安排。
What is the main lesson of the story?|Study how a service works before expanding it.|Bicycles should only be used in the morning.|A sports office needs long opening hours.|A free service rarely attracts students.|两次小改动都在检验原有资源能否更好利用。"""),
passage("""Most visitors to a city park notice the flowers. Mei, a biology student, paid more attention to the small signs beside them. Some signs carried only the name of a plant. Others also asked a question, such as “Can you find a leaf with a red edge?” Mei wondered if questions helped children look more closely.

She put up two sets of signs along the same path on different weekends. On the first weekend each sign gave a fact. On the second it asked visitors to find evidence of that fact. A student at the end of the path asked children to draw one of the plants they had seen. No one was asked to remember a name.

The second group included more details in their drawings, but they also spent longer on the path. Mei could not tell whether it was the extra time or the questions that made the difference. She tried again with two school groups. This time both groups had twenty minutes.

The difference became smaller but did not disappear. A teacher suggested using questions on every sign. Mei preferred a mixture. She had noticed that some children stopped reading when they found three questions in a row. A short fact, she thought, might give them a welcome rest.""",
"""What caught Mei’s attention?|The signs near the plants.|The price of flowers.|The length of the path.|The number of teachers.|首段第二句指小标牌。
How did Mei check what children had noticed?|She asked for drawings.|She tested plant names.|She counted their questions.|She recorded their voices.|第二段通过画画检查观察效果。
Why did both school groups get twenty minutes?|To control the effect of time.|To let teachers prepare.|To finish before rain.|To teach children to draw.|第三段指出额外时间可能影响结果。
What happened in the second test?|A smaller difference remained.|The drawings were lost.|Both groups ignored the signs.|The first group took longer.|末段首句说明差异缩小但仍存在。
Why did Mei want different kinds of signs?|Too many questions might tire readers.|Facts cost less to print.|Questions were too hard for adults.|Teachers asked her to do so.|连续遇到问题，有些孩子就不再阅读。"""),
passage("""A small town in central China once held its market on a narrow street. At six each morning, farmers set out fruit and vegetables. By nine the street was so crowded that a person carrying two bags could hardly turn around. When a new market hall opened nearby, the town expected everyone to welcome it.

The hall had wide passages, clean water and a roof that kept out the rain. Nevertheless, after a month, nearly a third of the selling spaces were empty. A survey found that several farmers had begun selling from their homes. They said the daily rent was reasonable. What troubled them was the rule that each seller had to pay for a whole month in advance.

One farmer grew a kind of peach that was ready for sale for only ten days. Another brought eggs whenever she had enough, usually twice a week. A monthly space made little sense to either of them.

The manager set aside twenty spaces that could be booked for a day. The daily price was slightly higher than the rate paid by regular sellers. Even so, these spaces were usually taken before seven. The hall now earns more from rent, although the price of a monthly space has stayed the same.""",
"""Why was the old street inconvenient?|It was crowded.|It was far from farms.|It had no customers.|It opened too late.|第一段提到拿着袋子难以转身。
What did the farmers object to?|Paying for a full month in advance.|The distance to the hall.|The lack of water.|The quality of the roof.|第二段末句说明预付整月租金是难点。
Why does the writer mention peaches?|To illustrate a short selling season.|To describe a new farming method.|To compare the taste of fruit.|To explain the price of eggs.|桃子只有十天销售期，租整月不划算。
What does “set aside” most nearly mean?|Reserved.|Sold.|Removed.|Measured.|留出二十个摊位用于日租。
What can we learn from the passage?|Flexible terms helped attract sellers.|Daily spaces were cheaper per day.|The hall lowered its monthly price.|Most farmers stopped growing fruit.|日租单价略高，但很快订满。"""),
passage("""A museum wanted to record the sounds of an old railway station before it closed. Its first recording, made on a quiet Sunday, was clear enough for listeners to hear a clock above the ticket window. Yet when the recording was played to former station workers, one of them shook his head. “I worked there for thirty years,” he said, “and I never heard that clock.”

The workers remembered porters calling out, children asking questions and the sound of cups in a nearby tea shop. To them, the station had always been a busy place. The museum team returned on a Friday evening and made another recording. This one won the workers’ approval, although the clock could hardly be heard.

When the exhibition opened, the team decided to include both recordings. Visitors could press one button to hear Sunday morning and another to hear Friday evening. Between the two buttons was a photograph of the ticket window. Some visitors spent a surprisingly long time looking at it as they listened.

A year later, the museum began a project on a street of small shops. This time the team talked to people who worked there before deciding when to take out their equipment. They also invited the shop owners to choose sounds that they thought might soon be lost.""",
"""What could be heard clearly on Sunday?|A clock.|A train driver.|Children singing.|A shop owner.|第一段提到窗上方钟的声音。
Why did one worker shake his head?|The recording differed from his memory.|He disliked being photographed.|The station had no clock.|The sound was too low.|他记得的是忙碌的车站。
What does “This one” in Paragraph 2 refer to?|The Friday recording.|The tea shop.|The old clock.|A question.|指前一句的另一次录音。
What could visitors do at the exhibition?|Compare two sounds of the same place.|Take home an old clock.|Buy a railway ticket.|Record their own songs.|两个按钮可播放不同时间的录音。
How did the team change its approach for the shop project?|It consulted local workers first.|It recorded only on Sundays.|It avoided busy hours.|It stopped using equipment.|最后一段强调先询问工作者。""")]
cloze="""I used to think that teaching a skill was simple. All I had to do was show someone (21) ____ I did it. Last spring, I volunteered (22) ____ at a weekend cooking class. My first task was to teach six teenagers how to make bread.

I put the ingredients on the table and asked everyone to watch me (23) ____. Within ten minutes, my dough was ready. To my (24) ____, when I asked the class to begin, nobody moved. One girl finally asked how (25) ____ water she should use. I realized that I had added water without (26) ____ it.

We started (27) ____ from the beginning. This time, I poured the water into a cup (28) ____ had clear marks on the side. I also explained (29) ____ the amount might change on a wet day. Soon everybody was busy, (30) ____ one boy whose dough stuck to his hands.

My first thought was to take (31) ____ and finish the job for him. Then I remembered the girl’s (32) ____. Instead of fixing the problem, I asked the boy to compare his dough (33) ____ mine. He decided that he (34) ____ a little more flour. A few minutes later, he held up a smooth ball and (35) ____.

Before the class ended, I gave each student a card and (36) ____ them to write down one thing they had learned. The boy wrote, “Add flour a little at a time.” I kept a card for (37) ____, too. On it I wrote, “Give people time to (38) ____ a problem.” Since that day, I (39) ____ more time listening and less time (40) ____ off my skills."""
cl=[(s.split(':')[0],'A',s.split(':')[1]) for s in """how|whose|where|when:展示做法，how 表方式。
to help|helping|help|helped:volunteer to do 主动做某事。
carefully|careful|care|careless:副词修饰 watch。
surprise|happiness|relief|comfort:后文无人动手，令我意外。
much|many|often|long:water 不可数。
measuring|measure|measured|measures:without 后接动名词。
again|apart|away|ahead:从头再来。
that|who|what|whose:指杯子，在从句中作主语。
why|which|whose|what:解释用水量变化的原因。
except|including|beside|among:只有男孩遇到困难，排除他。
over|after|off|out:take over 接手。
question|decision|invitation|order:回忆起女孩刚才的问题。
with|at|by|from:compare A with B。
needed|refused|avoided|wasted:面团粘手，需要面粉。
smiled|failed|left|cried:成功后微笑。
asked|let|made|had:ask sb to do。
myself|itself|herself|yourself:说话人给自己留卡片。
solve|create|hide|forget:留出时间解决问题。
have spent|spend|am spending|had spent:Since that day 到现在。
showing|show|showed|shown:spend time doing，show off 炫耀。""".splitlines()]
tf="""When a college introduced a quiet hour in its dining hall, it did not ask students to stop talking. It simply turned off the music from one to two in the afternoon and moved the return point for used dishes away from the tables. The change was made on weekdays only.

The idea came from a student who found it difficult to follow conversations in a noisy room. After a four-week trial, staff asked 120 students about the change. Ninety liked it, twenty had noticed no difference, and ten preferred the music. The college kept the quiet hour and put up a sign explaining the idea. The price of lunch remained unchanged."""
judge=[
('Students had to eat in silence.','B','仍可交谈。'),('The music stopped for an hour on weekdays.','A','工作日午后一点到两点。'),('The suggestion came from a teacher.','B','提议者是学生。'),('Three quarters of those surveyed liked the change.','A','90 除以 120 等于四分之三。'),('Lunch became more expensive.','B','价格未变。')]
source='过去，村民们常常把旧报纸扔掉。如今，他们每周收集一次报纸，把它们制成纸袋。当地商店免费向顾客提供这些袋子。这一小小的改变减少了塑料的使用。'
gap='In the past, villagers often (51) ____ old newspapers away. Now they (52) ____ them once a week and turn them (53) ____ paper bags. Local shops offer the bags to customers free of (54) ____. This small change has (55) ____ the use of plastic.'
bank=['collect','reduced','charge','into','threw','through','costly','collection','reduce','throwing']
gb=[('E','threw','过去用一般过去时。'),('A','collect','现在经常收集。'),('D','into','turn into 变为。'),('C','charge','free of charge 免费。'),('B','reduced','has 加过去分词。')]
zh=[
('The sooner we leave, the less traffic we will meet.',['我们越早出发，遇到的车就越少。','只有早走，才遇得到车。','我们走得越慢，车就越少。','交通越好，我们出发越早。'],'A','两个比较级，sooner 指更早。'),
('It was the driver who returned my bag.',['正是司机把包还给了我。','我把包还给了司机。','司机想要回自己的包。','有人把司机的包还给了我。'],'A','强调动作执行者司机。'),
('I can hardly afford the time to go shopping.',['我几乎抽不出时间去购物。','我经常抽时间购物。','我几乎没钱去购物。','我购物时很努力。'],'A','hardly 表几乎不，宾语是时间。'),
('The roads are twice as wide as they used to be.',['道路宽度是原来的两倍。','道路比以前宽了两倍。','道路宽度只有原来一半。','道路和以前一样宽。'],'A','twice as wide 表两倍宽。'),
('Visitors are not allowed to enter unless they show a ticket.',['参观者须出示门票才能进入。','即使出示门票也不准进入。','参观者进场后才能买票。','参观者无需出示门票。'],'A','unless 表示除非。')]

