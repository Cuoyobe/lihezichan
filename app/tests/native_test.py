import os,subprocess,shutil,tempfile
from pathlib import Path
from openpyxl import Workbook,load_workbook

root=Path(__file__).resolve().parent.parent
jdk=root.parent/'work/toolchain/java/jdk-17.0.21.1+2'
def command(name):
    j=Path(os.getenv('JZ_JDK',jdk if jdk.exists() else os.getenv('JAVA_HOME','.')))/'bin'/(name+('.exe' if os.name=='nt' else ''))
    return str(j) if j.exists() else shutil.which(name)
with tempfile.TemporaryDirectory() as tmp:
    work=Path(tmp)
    book=Workbook()
    sheet=book.active
    sheet.append(['编号','名称','金额','币种'])
    sheet.append([1,'活期账户',None,'人民币'])
    book.save(work/'external.xlsx')
    subprocess.run([command('javac'),'-encoding','UTF-8','-d',work,'src/Sealed.java','src/ReminderPlan.java','src/Workbook.java','src/Release.java','tests/ReleaseTest.java','tests/NativeTest.java'],cwd=root,check=True)
    subprocess.run([command('java'),'-ea','-cp',work,'cn.jingzhi.ledger.ReleaseTest'],cwd=root,check=True)
    subprocess.run([command('java'),'-cp',work,'cn.jingzhi.ledger.NativeTest',work],cwd=root,check=True)
    book=load_workbook(work/'trial.xlsx')
    assert book.sheetnames==['资产负债','汇总']
    assert book.active['C2'].value==120.45 and book.active['D2'].data_type=='s'
    print('PASS: openpyxl verified workbook tabs, numeric amounts and literal text')
