"""Build with Python 3.10+, OpenJDK 17 and Android SDK 35. No Gradle or internet required."""
import os,sys,subprocess,secrets,zipfile,hashlib,shutil
from pathlib import Path
os.chdir(Path(__file__).resolve().parent)
tool=Path('../work/toolchain').resolve()
local=tool/'java/jdk-17.0.21.1+2'
home=Path(os.environ.get('JZ_JDK',local if local.exists() else os.environ.get('JAVA_HOME','')))
sdk=Path(os.environ.get('ANDROID_HOME',os.environ.get('ANDROID_SDK_ROOT','')))
platform=tool/'platform/android-35/android.jar'
if not platform.exists():platform=sdk/'platforms/android-35/android.jar'
bt=tool/'tools/android-15'
if not bt.exists():bt=sdk/'build-tools/35.0.0'
out=Path('../outputs').resolve();out.mkdir(exist_ok=True)
b=Path('../work/build').resolve()
b.mkdir(parents=True,exist_ok=True)
ext='.exe' if os.name=='nt' else ''
def run(*args,**kw):
    subprocess.run([str(a) for a in args],check=True,**kw)
java=home/'bin'/('java'+ext);javac=home/'bin'/('javac'+ext)
aapt=bt/('aapt2'+ext)
tmp=b/'assets'
tmp.mkdir(exist_ok=True)
html=Path('assets/shell.html').read_text('utf8')
for tag,name in [('CSS','style.css'),('ENGINE','ledger.js'),('PICTURE','picture.js'),('VIEWS','ui.js'),('TEST','')]:
    data=(Path('assets')/name).read_text('utf8') if tag!='TEST' else ''
    html=html.replace('@@'+tag+'@@',data)
(tmp/'index.html').write_text(html,'utf8')
manifest=Path('AndroidManifest.xml').read_text('utf8')
(b/'AndroidManifest.xml').write_text(manifest,'utf8')
run(aapt,'compile','--dir','res','-o',b/'res.zip')
run(aapt,'link','-I',platform,'--manifest',b/'AndroidManifest.xml','--java',b/'gen','--custom-package','cn.jingzhi.ledger','-A',tmp,'-o',b/'base.apk',b/'res.zip')
classes=b/'classes'
if classes.exists():
    for f in classes.rglob('*.class'): f.unlink()
classes.mkdir(exist_ok=True)
run(javac,'-encoding','UTF-8','--release','8','-g:none','-cp',platform,'-d',classes,*Path('src').glob('*.java'),*list((b/'gen').rglob('R.java')))
with zipfile.ZipFile(b/'code.jar','w') as z:
    for f in classes.rglob('*.class'):z.write(f,f.relative_to(classes))
run(java,'-cp',bt/'lib/d8.jar','com.android.tools.r8.D8','--min-api','26','--release','--lib',platform,'--output',b,b/'code.jar')
with zipfile.ZipFile(b/'base.apk','a') as z:z.write(b/'classes.dex','classes.dex')
run(bt/('zipalign'+ext),'-f','-p','4',b/'base.apk',b/'aligned.apk')
keys=Path(os.environ.get('JZ_KEYS','../signing')).resolve()
keys.mkdir(exist_ok=True)
store=keys/'ledger-release.p12'
dpapi=keys/'local.dpapi'
def protect(data,reverse=False):
    import ctypes as ct
    class Blob(ct.Structure):
        _fields_=[('size',ct.c_uint32),('ptr',ct.c_void_p)]
    raw=ct.create_string_buffer(data)
    src=Blob(len(data),ct.cast(raw,ct.c_void_p));dst=Blob()
    fn=ct.windll.crypt32.CryptUnprotectData if reverse else ct.windll.crypt32.CryptProtectData
    if not fn(ct.byref(src),None,None,None,None,1,ct.byref(dst)):raise ct.WinError()
    try:return ct.string_at(dst.ptr,dst.size)
    finally:ct.windll.kernel32.LocalFree(ct.c_void_p(dst.ptr))
if not os.environ.get('JZ_STOREPASS'):
    if os.name!='nt':sys.exit('Set JZ_STOREPASS with a private passphrase for this keystore.')
    if not dpapi.exists():
        if store.exists():sys.exit('Do not replace an existing signing key. Restore local.dpapi or set JZ_STOREPASS.')
        os.environ['JZ_STOREPASS']=secrets.token_hex(28)
        enc=protect(os.environ['JZ_STOREPASS'].encode())
        if protect(enc,True)!=os.environ['JZ_STOREPASS'].encode():raise RuntimeError('Local credential protection failed')
        dpapi.write_bytes(enc)
    else:
        os.environ['JZ_STOREPASS']=protect(dpapi.read_bytes(),True).decode()
if not store.exists():
    run(home/'bin'/('keytool'+ext),'-genkeypair','-noprompt','-storetype','PKCS12','-keystore',store,'-storepass:env','JZ_STOREPASS','-alias','ledger','-keyalg','RSA','-keysize','3072','-validity','12000','-dname','CN=Private Ledger, O=Personal Software')
apk=out/'资产总览_V2.0.2.apk'
sign=[java,'-jar',bt/'lib/apksigner.jar']
run(*sign,'sign','--ks',store,'--ks-pass','env:JZ_STOREPASS','--ks-key-alias','ledger','--v4-signing-enabled','false','--out',apk,b/'aligned.apk')
run(*sign,'verify','--verbose','--print-certs',apk)
run(bt/('zipalign'+ext),'-c','4',apk)
print('SHA-256',hashlib.sha256(apk.read_bytes()).hexdigest())
print(apk,apk.stat().st_size)
