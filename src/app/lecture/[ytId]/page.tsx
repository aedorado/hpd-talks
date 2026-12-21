import fs from 'fs';
import path from 'path';
import { notFound } from 'next/navigation';
import lecturesData from '@/../data/lectures.json';
import { Lecture } from '@/types/lecture';
import { SiteShell } from '@/components/layout/SiteShell';
import { LectureTranscript, TranscriptSegment } from '@/components/transcript/LectureTranscript';

const TRANSCRIPT_DIR = path.join(process.cwd(), 'public', 'transcripts');
const ALL_LECTURES = lecturesData as Lecture[];

// Only lectures with a transcript file get a page; any other id is a 404.
export const dynamicParams = false;

export function generateStaticParams() {
  return fs
    .readdirSync(TRANSCRIPT_DIR)
    .filter((f) => f.endsWith('.json'))
    .map((f) => ({ ytId: f.replace(/\.json$/, '') }));
}

export default async function LecturePage({
  params,
}: {
  params: Promise<{ ytId: string }>;
}) {
  const { ytId } = await params;
  const lecture = ALL_LECTURES.find((l) => (l.yt_id || l.id) === ytId);
  const file = path.join(TRANSCRIPT_DIR, `${ytId}.json`);
  if (!lecture || !fs.existsSync(file)) notFound();
  const doc = JSON.parse(fs.readFileSync(file, 'utf-8')) as {
    segments: TranscriptSegment[];
    disclaimer: string;
  };

  return (
    <SiteShell totalLectures={ALL_LECTURES.length} totalShorts={0}>
      <div className="lecture-layout">
        <section className="controls-card lecture-info">
          <p className="lecture-kicker">{lecture.category}</p>
          <h2 className="lecture-title">{lecture.title}</h2>
          <p className="lecture-meta">
            {lecture.speaker} · {lecture.upload_date} · {lecture.duration}
          </p>
          {lecture.subcategory && <p className="lecture-meta">{lecture.subcategory}</p>}
          <div className="lecture-links">
            <a className="lecture-yt" href={`/#v=${ytId}`}>← Back to Katha Sangraha</a>
            <a className="lecture-yt" href={lecture.url} target="_blank" rel="noopener noreferrer">
              Watch on YouTube ↗
            </a>
          </div>
        </section>

        <LectureTranscript ytId={ytId} segments={doc.segments} disclaimer={doc.disclaimer} />
      </div>
    </SiteShell>
  );
}
