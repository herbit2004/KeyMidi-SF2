// macOS-only independent SMF reader/writer for the integration test.
// No playback, devices, downloaded dependencies or project parser involved.
#include <AudioToolbox/AudioToolbox.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#define CHECK(fn) do { OSStatus err=(fn); if(err!=noErr){ \
  fprintf(stderr,"%s returned %d\n", #fn, (int)err); exit(2); } } while(0)

static void channel(MusicTrack t,double at,unsigned char status,unsigned char d1,unsigned char d2){
  MIDIChannelMessage m={status,d1,d2,0};
  CHECK(MusicTrackNewMIDIChannelEvent(t,at,&m));
}
static void note(MusicTrack t,double at,unsigned char ch,unsigned char key,unsigned char vel,
                 unsigned char release,float duration){
  MIDINoteMessage m={ch,key,vel,release,duration};
  CHECK(MusicTrackNewMIDINoteEvent(t,at,&m));
}
static void meta(MusicTrack track,double beat,UInt8 type,const UInt8 *bytes,UInt32 len){
  MIDIMetaEvent *msg=calloc(1,sizeof(*msg)+len);
  if(!msg)exit(3);
  msg->metaEventType=type;
  msg->dataLength=len;
  memcpy(msg->data,bytes,len);
  CHECK(MusicTrackNewMetaEvent(track,beat,msg));
  free(msg);
}
static void sample(MusicSequence seq,CFURLRef file){
  MusicTrack conductor,solo,drums;
  CHECK(MusicSequenceGetTempoTrack(seq,&conductor));
  CHECK(MusicTrackNewExtendedTempoEvent(conductor,0,100));
  CHECK(MusicTrackNewExtendedTempoEvent(conductor,3,125));
  meta(conductor,0,0x58,(UInt8[]){6,3,36,8},4);
  meta(conductor,0,0x59,(UInt8[]){254,1},2);
  meta(conductor,3,0x58,(UInt8[]){4,2,24,8},4);
  CHECK(MusicSequenceNewTrack(seq,&solo));
  CHECK(MusicSequenceNewTrack(seq,&drums));
  meta(solo,0,3,(UInt8 *)"Lead",4);
  meta(drums,0,3,(UInt8 *)"Kit",3);
  channel(solo,0,0xb2,0,1);
  channel(solo,0,0xb2,32,5);
  channel(solo,0,0xc2,26,0);
  channel(solo,0,0xb2,101,0);
  channel(solo,0,0xb2,100,0);
  channel(solo,0,0xb2,6,12);
  channel(solo,0,0xb2,38,25);
  channel(solo,0,0xb2,101,127);
  channel(solo,0,0xb2,100,127);
  note(solo,.125,2,64,93,41,1.25);
  channel(solo,.25,0xb2,64,127);
  channel(solo,.5,0xe2,0,0);
  channel(solo,.75,0xe2,127,127);
  channel(solo,1,0xe2,0,64);
  channel(solo,1.125,0xa2,64,52);
  channel(solo,1.25,0xd2,62,0);
  channel(solo,1.5,0xb2,7,101);
  channel(solo,1.75,0xb2,11,81);
  channel(solo,2,0xb2,64,0);
  channel(solo,3,0xb2,0,0);
  channel(solo,3,0xb2,32,0);
  channel(solo,3,0xc2,4,0);
  note(solo,3.125,2,60,70,35,.75);
  channel(drums,0,0xc9,0,0);
  note(drums,0,9,36,96,4,.25);
  note(drums,1.5,9,38,85,7,.25);
  CHECK(MusicSequenceFileCreate(seq,file,kMusicSequenceFile_MIDIType,kMusicSequenceFileFlags_EraseFile,960));
}
static void dump(MusicTrack t,int track){
  MusicEventIterator it;
  CHECK(NewMusicEventIterator(t,&it));
  Boolean has;
  for(;;){
    CHECK(MusicEventIteratorHasCurrentEvent(it,&has));
    if(!has)break;
    MusicEventType kind;
    MusicTimeStamp time;
    UInt32 size;
    const void *data;
    CHECK(MusicEventIteratorGetEventInfo(it,&time,&kind,&data,&size));
    printf("%d %.12g ",track,time);
    if(kind==kMusicEventType_MIDINoteMessage){
      const MIDINoteMessage *m=data;
      printf("N %u %u %u %u %.12g",m->channel,m->note,m->velocity,m->releaseVelocity,m->duration);
    }else if(kind==kMusicEventType_MIDIChannelMessage){
      const MIDIChannelMessage *m=data;
      printf("C %u %u %u",m->status,m->data1,m->data2);
    }else if(kind==kMusicEventType_ExtendedTempo){
      const ExtendedTempoEvent *m=data;
      printf("T %.12g",m->bpm);
    }else if(kind==kMusicEventType_Meta){
      const MIDIMetaEvent *m=data;
      printf("M %u",m->metaEventType);
      for(UInt32 j=0;j<m->dataLength;j++)printf(" %u",m->data[j]);
    }else printf("X %u",(unsigned int)kind);
    putchar('\n');
    CHECK(MusicEventIteratorNextEvent(it));
  }
  CHECK(DisposeMusicEventIterator(it));
}
int main(int argc,char **argv){
  if(argc!=3 || (strcmp(argv[1],"read") && strcmp(argv[1],"write")))return 1;
  CFURLRef url=CFURLCreateFromFileSystemRepresentation(NULL,(UInt8 *)argv[2],strlen(argv[2]),false);
  MusicSequence seq;
  CHECK(NewMusicSequence(&seq));
  if(!strcmp(argv[1],"write"))sample(seq,url);
  else{
    if(!strcmp(argv[2],"-")){
      // Pipe edited data directly from the audit, keeping the user's
      // original files and their directory completely untouched.
      CFMutableDataRef data=CFDataCreateMutable(NULL,0);
      if(!data)return 2;
      UInt8 chunk[16384];
      size_t n;
      while((n=fread(chunk,1,sizeof chunk,stdin)))CFDataAppendBytes(data,chunk,(CFIndex)n);
      if(ferror(stdin))return 2;
      CHECK(MusicSequenceFileLoadData(seq,data,kMusicSequenceFile_MIDIType,0));
      CFRelease(data);
    }else CHECK(MusicSequenceFileLoad(seq,url,kMusicSequenceFile_MIDIType,0));
    UInt32 count;
    MusicTrack t;
    CHECK(MusicSequenceGetTempoTrack(seq,&t));
    dump(t,-1);
    CHECK(MusicSequenceGetTrackCount(seq,&count));
    for(UInt32 j=0;j<count;j++){
      CHECK(MusicSequenceGetIndTrack(seq,j,&t));
      dump(t,j);
    }
  }
  CHECK(DisposeMusicSequence(seq));
  CFRelease(url);
  return 0;
}
